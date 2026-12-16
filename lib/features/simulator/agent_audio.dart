import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

/// Plays Sarvam's recordings and records the farmer's answers.
class AgentAudio {
  AudioPlayer? _player;
  AudioRecorder? _recorder;
  Completer<bool>? _turn; // the recording in progress; true = keep it
  Future<void>? _closing; // the last recording, until its file is gone

  static bool get canRecord => !kIsWeb && (Platform.isAndroid || Platform.isIOS);

  Future<bool> askMicrophone() async => canRecord && await (_recorder ??= AudioRecorder()).hasPermission();

  /// Returns when the recording has been played to the end, or stopped.
  Future<void> play(String mp3Base64) async {
    final p = _player ??= AudioPlayer();
    final done = Completer<void>();
    final sub = p.onPlayerStateChanged.listen((s) {
      if (s != PlayerState.playing && s != PlayerState.paused && !done.isCompleted) done.complete();
    });
    try {
      await p.play(BytesSource(base64Decode(mp3Base64), mimeType: 'audio/mpeg'));
      await done.future.timeout(const Duration(minutes: 2), onTimeout: () {});
    } finally {
      await sub.cancel();
    }
  }

  Future<void> stopPlaying() async => _player?.stop();

  /// Records one answer and stops by itself after a pause.
  /// Null when nobody spoke or the recording was cancelled.
  Future<Uint8List?> record() async {
    final closed = Completer<void>();
    _closing = closed.future;
    final turn = _turn = Completer<bool>();
    final r = _recorder ??= AudioRecorder();
    final file = File('${(await getTemporaryDirectory()).path}/answer.m4a');
    StreamSubscription<Amplitude>? levels;
    try {
      await r.start(const RecordConfig(sampleRate: 16000, numChannels: 1, noiseSuppress: true), path: file.path);
      final started = DateTime.now();
      var quietest = 0.0, spoke = false;
      var lastVoice = started;
      levels = r.onAmplitudeChanged(const Duration(milliseconds: 120)).listen((a) {
        if (turn.isCompleted) return;
        final now = DateTime.now(), level = max(a.current, -60.0);
        // A field is never silent: speech means clearly louder than the background.
        quietest = min(quietest, level);
        if (level > max(quietest + 12, -42)) {
          spoke = true;
          lastVoice = now;
        }
        final total = now.difference(started);
        final paused = spoke && now.difference(lastVoice) > const Duration(milliseconds: 1600);
        if (paused || total > const Duration(seconds: 20)) {
          turn.complete(spoke);
        } else if (!spoke && total > const Duration(seconds: 8)) {
          turn.complete(false);
        }
      });
      final keep = await turn.future;
      await r.stop();
      return keep && await file.exists() ? await file.readAsBytes() : null;
    } finally {
      if (!turn.isCompleted) turn.complete(false);
      await levels?.cancel();
      try {
        if (await file.exists()) await file.delete(); // the farmer's voice is not kept on the phone
      } catch (_) {}
      closed.complete();
    }
  }

  bool get recording => _turn != null && !_turn!.isCompleted;

  void finish({required bool keep}) {
    if (recording) _turn!.complete(keep);
  }

  Future<void> dispose() async {
    finish(keep: false);
    await _closing;
    await _player?.dispose();
    await _recorder?.dispose();
  }
}
