import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:speech_to_text/speech_to_text.dart';
import '../../app/providers.dart';
import '../../app/theme/app_colors.dart';
import '../../core/constants/api_constants.dart';
import '../../core/network/api_client.dart';
import 'agent_audio.dart';

/// An incoming call inside the app, used until Sarvam can ring the real phone.
/// The words come from the server. With a Sarvam key on the server, Sarvam also
/// speaks and listens; without one, this phone's own voice and listener do.
class CallScreen extends ConsumerStatefulWidget {
  /// The server's answer to /voice/simulate: line, text, hints, language.
  final Map<String, dynamic> call;
  const CallScreen({super.key, required this.call});

  @override
  ConsumerState<CallScreen> createState() => _CallScreenState();
}

enum _Stage { ringing, talking }

class _CallScreenState extends ConsumerState<CallScreen> {
  static const _codes = {'Marathi': 'mr-IN', 'Hindi': 'hi-IN', 'English': 'en-IN'};

  final _tts = FlutterTts();
  final _speech = SpeechToText();
  final _audio = AgentAudio();
  late final bool _sarvam = widget.call['sarvam'] == true && AgentAudio.canRecord;
  final _typed = TextEditingController();
  final _scroll = ScrollController();
  final _lines = <({bool farmer, String text})>[];
  late List<dynamic> _hints = widget.call['hints'] as List<dynamic>;
  late final String _code = _codes[widget.call['language']] ?? 'mr-IN';

  _Stage _stage = _Stage.ringing;
  Timer? _clock, _giveUp;
  int _seconds = 0, _turn = 0;
  bool _speaking = false, _listening = false, _waiting = false, _micReady = false, _heard = false;
  String? _note;

  /// The phone's own ringtone, see MainActivity.kt. Other platforms stay quiet.
  static Future<void> _ringer(String action) async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    try {
      await const MethodChannel('krushisarthi/ringer').invokeMethod<void>(action);
    } catch (_) {}
  }

  @override
  void initState() {
    super.initState();
    _ring();
  }

  void _ring() {
    _ringer('start');
    _giveUp = Timer(const Duration(seconds: 40), _end);
  }

  void _stopRinging() {
    _giveUp?.cancel();
    _ringer('stop');
  }

  Future<void> _answer() async {
    _stopRinging();
    setState(() => _stage = _Stage.talking);
    _clock = Timer.periodic(const Duration(seconds: 1), (_) => setState(() => _seconds++));
    try {
      // Asks for the microphone once, before the agent starts talking.
      _micReady = _sarvam ? await _audio.askMicrophone() : await _speech.initialize(
        onStatus: (s) {
          if (s == 'done' || s == 'notListening') _stoppedListening();
        },
        onError: (_) => _stoppedListening(),
      );
    } catch (_) {
      _micReady = false; // blocked, or no speech service: buttons and typing still work
    }
    try {
      await _chooseVoice().timeout(const Duration(seconds: 4));
    } catch (_) {
      _note = 'This phone cannot speak. Read the words here.';
    }
    if (mounted) await _say(widget.call['text'] as String, widget.call['audio'] as String?);
  }

  Future<void> _chooseVoice() async {
    await _tts.awaitSpeakCompletion(true);
    if (await _tts.isLanguageAvailable(_code) == true) {
      await _tts.setLanguage(_code);
    } else if (_code == 'mr-IN' && await _tts.isLanguageAvailable('hi-IN') == true) {
      await _tts.setLanguage('hi-IN'); // same script, so Marathi can still be read out
    } else {
      _note = 'This phone has no ${widget.call['language']} voice. Install it in Settings → Text-to-speech.';
    }
    await _tts.setSpeechRate(0.48);
  }

  Future<void> _say(String text, String? audio) async {
    if (!mounted) return;
    final turn = ++_turn;
    setState(() {
      _lines.add((farmer: false, text: text));
      _speaking = true;
    });
    _toEnd();
    try {
      if (audio != null) {
        await _audio.play(audio);
      } else if (_note == null) {
        await _tts.speak(text);
      }
    } catch (_) {}
    if (!mounted || !_speaking || turn != _turn) return; // the farmer already answered
    setState(() => _speaking = false);
    await _listen();
  }

  Future<void> _listen() async {
    if (!mounted || !_micReady || _listening || _waiting) return;
    setState(() {
      _listening = true;
      _heard = false;
    });
    if (_sarvam) return _listenWithSarvam();
    try {
      await _speech.listen(
        onResult: (r) {
          if (!r.finalResult || _heard) return;
          _heard = true;
          if (r.recognizedWords.trim().isNotEmpty) _reply(r.recognizedWords.trim());
        },
        listenOptions: SpeechListenOptions(
          localeId: _code.replaceAll('-', '_'),
          listenFor: const Duration(seconds: 12),
          pauseFor: const Duration(seconds: 4),
          partialResults: true,
          cancelOnError: true,
        ),
      );
    } catch (_) {
      _stoppedListening();
    }
  }

  Future<void> _listenWithSarvam() async {
    Uint8List? answer;
    try {
      answer = await _audio.record();
    } catch (_) {}
    _stoppedListening();
    if (!mounted || answer == null) return;
    await _exchange((api) => api.post<Map<String, dynamic>>(
          ApiConstants.voiceSimulateListen,
          queryParameters: {'line': widget.call['line']},
          data: answer,
          options: Options(contentType: 'audio/mp4'),
        ));
  }

  void _stoppedListening() {
    if (mounted && _listening) setState(() => _listening = false);
  }

  Future<void> _reply(String words, {String data = ''}) async {
    if (_waiting || words.isEmpty) return;
    setState(() => _lines.add((farmer: true, text: words)));
    await _exchange((api) => api.post<Map<String, dynamic>>(
          ApiConstants.voiceSimulateSay,
          data: {'line': widget.call['line'], if (data.isEmpty) 'text': words else 'data': data},
        ));
  }

  /// Sends one answer, then shows and speaks what comes back.
  Future<void> _exchange(Future<Response<Map<String, dynamic>>> Function(ApiClient api) send) async {
    if (_waiting) return;
    final old = _hints;
    setState(() {
      _speaking = _listening = false;
      _waiting = true;
      _hints = const [];
    });
    _toEnd();
    await _quiet();
    Map<String, dynamic>? reply;
    String? problem;
    try {
      reply = (await send(await ref.read(apiClientProvider.future))).data!;
      if (reply['heard'] == '') problem = 'I did not hear that. Tap the microphone and say it again.';
    } catch (_) {
      problem = 'The line is not clear. Please say it again.';
    }
    if (!mounted) return;
    setState(() {
      _waiting = false;
      if (problem != null) {
        _lines.add((farmer: false, text: problem));
        _hints = old;
        return;
      }
      if (reply!['heard'] != null) _lines.add((farmer: true, text: reply['heard'] as String));
      _hints = reply['hints'] as List<dynamic>;
    });
    _toEnd();
    if (problem == null) await _say(reply!['text'] as String, reply['audio'] as String?);
  }

  Future<void> _quiet() async {
    _audio.finish(keep: false);
    try {
      await _audio.stopPlaying();
    } catch (_) {}
    try {
      await _tts.stop();
    } catch (_) {}
    try {
      await _speech.cancel();
    } catch (_) {}
  }

  void _toEnd() => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients) {
          _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
        }
      });

  void _end() {
    if (mounted) Navigator.of(context).pop();
  }

  @override
  void dispose() {
    _stopRinging();
    _clock?.cancel();
    unawaited(_quiet().whenComplete(_audio.dispose));
    _typed.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: AppColors.primaryGreenDark,
        body: SafeArea(child: _stage == _Stage.ringing ? _ringing() : _talking()),
      ),
    );
  }

  Widget _ringing() => Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 48),
          child: Column(
            children: [
              const Text('Incoming call', style: TextStyle(color: Colors.white, fontSize: 17)),
              const SizedBox(height: 36),
              const CircleAvatar(radius: 56, backgroundColor: Colors.white, child: Icon(Icons.eco_rounded, size: 64, color: AppColors.primaryGreen)),
              const SizedBox(height: 24),
              const Text('KrushiSarthi', style: TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              const Text('AI farm assistant', style: TextStyle(color: Colors.white, fontSize: 17)),
              const Spacer(),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _round(Icons.call_end_rounded, 'Decline', AppColors.statusCritical, _end),
                  _round(Icons.call_rounded, 'Answer', AppColors.primaryGreenLight, _answer),
                ],
              ),
            ],
          ),
        ),
      );

  Widget _round(IconData icon, String label, Color color, VoidCallback onTap) => Column(
        children: [
          SizedBox.square(
            dimension: 76,
            child: IconButton.filled(
              onPressed: onTap,
              tooltip: label,
              style: IconButton.styleFrom(backgroundColor: color, foregroundColor: Colors.white),
              icon: Icon(icon, size: 36),
            ),
          ),
          const SizedBox(height: 10),
          Text(label, style: const TextStyle(color: Colors.white, fontSize: 16)),
        ],
      );

  Widget _talking() {
    final time = '${(_seconds ~/ 60).toString().padLeft(2, '0')}:${(_seconds % 60).toString().padLeft(2, '0')}';
    final status = _waiting
        ? 'Checking your farm…'
        : _speaking
            ? 'Speaking'
            : _listening
                ? 'Listening to you…'
                : 'Your turn';
    return Column(
      children: [
        const SizedBox(height: 16),
        const Text('KrushiSarthi', style: TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w700)),
        const SizedBox(height: 4),
        Text('$time  ·  $status', style: const TextStyle(color: Colors.white, fontSize: 16)),
        Expanded(
          child: ListView(
            controller: _scroll,
            padding: const EdgeInsets.all(16),
            children: [
              if (_note != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(_note!, style: const TextStyle(color: AppColors.harvestGoldLight, fontSize: 15))),
              for (final l in _lines)
                Align(
                  alignment: l.farmer ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    constraints: const BoxConstraints(maxWidth: 320),
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: l.farmer ? AppColors.harvestGoldLight : Colors.white,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Text(l.text, style: const TextStyle(color: AppColors.lightOnSurface, fontSize: 17, height: 1.4)),
                  ),
                ),
            ],
          ),
        ),
        if (_hints.isNotEmpty && !_waiting)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final h in _hints)
                  ActionChip(
                    label: Text(h[0] as String),
                    labelStyle: const TextStyle(color: AppColors.lightOnSurface, fontSize: 15),
                    backgroundColor: AppColors.lightSurfaceVariant,
                    onPressed: () => _reply(h[0] as String, data: h[1] as String),
                  ),
              ],
            ),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: Row(
            children: [
              IconButton.filled(
                tooltip: _listening ? 'Done speaking' : 'Speak',
                iconSize: 28,
                padding: const EdgeInsets.all(14),
                onPressed: _micReady && !_waiting
                    ? () async {
                        if (_audio.recording) return _audio.finish(keep: true); // "I have finished"
                        setState(() => _speaking = false);
                        await _quiet();
                        await _listen();
                      }
                    : null,
                style: IconButton.styleFrom(backgroundColor: Colors.white, foregroundColor: AppColors.primaryGreenDark, disabledBackgroundColor: Colors.white24),
                icon: Icon(_listening ? Icons.hearing_rounded : Icons.mic_rounded),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  controller: _typed,
                  style: const TextStyle(color: AppColors.lightOnSurface),
                  textInputAction: TextInputAction.send,
                  decoration: const InputDecoration(
                    hintText: 'Or type',
                    hintStyle: TextStyle(color: AppColors.lightOnSurfaceVariant),
                    filled: true,
                    fillColor: Colors.white,
                  ),
                  onSubmitted: (v) {
                    _typed.clear();
                    _reply(v.trim());
                  },
                ),
              ),
              const SizedBox(width: 10),
              IconButton.filled(
                tooltip: 'End call',
                iconSize: 28,
                padding: const EdgeInsets.all(14),
                onPressed: _end,
                style: IconButton.styleFrom(backgroundColor: AppColors.statusCritical, foregroundColor: Colors.white),
                icon: const Icon(Icons.call_end_rounded),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
