import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:krushisarthi/app/providers.dart';
import 'package:krushisarthi/core/network/api_client.dart';
import 'package:krushisarthi/features/simulator/simulator_screen.dart';
import 'package:krushisarthi/shared/models/farmer_profile.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeApi extends ApiClient {
  final sent = <(String, dynamic)>[];
  final String mode;
  _FakeApi(this.mode);

  @override
  Future<Response<T>> post<T>(String path, {dynamic data, Map<String, dynamic>? queryParameters, Options? options}) async {
    sent.add((path, data));
    final body = path.endsWith('say')
        ? {'text': 'Wait, the soil has enough water.', 'hints': []}
        : mode == 'phone'
            ? {'mode': 'phone', 'phone': '…1234', 'text': 'x'}
            : {
                'mode': 'app', 'line': 'app:1', 'language': 'English', 'text': 'Rain may fall tomorrow.',
                'hints': [['Should I water?', 'do:water']],
              };
    return Response<T>(requestOptions: RequestOptions(path: path), data: body as T);
  }
}

Future<_FakeApi> _open(WidgetTester tester, String mode) async {
  tester.view.physicalSize = const Size(1080, 2340);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  SharedPreferences.setMockInitialValues({'demo_mode': false});
  final prefs = await SharedPreferences.getInstance();
  final api = _FakeApi(mode);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      apiClientProvider.overrideWith((ref) async => api),
      farmerProfileProvider.overrideWith((ref) async => const FarmerProfile(name: 'R', mobile: '', language: 'English')),
    ],
    child: const MaterialApp(home: SimulatorScreen()),
  ));
  await tester.pump();
  if (ProviderScope.containerOf(tester.element(find.byType(SimulatorScreen))).read(demoModeProvider)) {
    ProviderScope.containerOf(tester.element(find.byType(SimulatorScreen))).read(demoModeProvider.notifier).toggle();
    await tester.pump();
  }
  return api;
}

void main() {
  setUp(() {
    // A phone without a voice engine or microphone: buttons must still work.
    final m = TestWidgetsFlutterBinding.ensureInitialized().defaultBinaryMessenger;
    m.setMockMethodCallHandler(const MethodChannel('flutter_tts'), (c) async => 0);
    m.setMockMethodCallHandler(const MethodChannel('plugin.csdcorp.com/speech_to_text'), (c) async => false);
  });

  testWidgets('tap a service, answer the call, reply', (tester) async {
    final api = await _open(tester, 'app');
    await tester.tap(find.text('Rain tomorrow'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Incoming call'), findsOneWidget);
    expect(api.sent.single.$2, {'service': 'rain'});

    await tester.tap(find.byIcon(Icons.call_rounded).last);
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Rain may fall tomorrow.'), findsOneWidget);

    await tester.tap(find.widgetWithText(ActionChip, 'Should I water?'));
    await tester.pump(const Duration(milliseconds: 500));
    expect(api.sent.last.$2, {'line': 'app:1', 'data': 'do:water'});
    expect(find.text('Wait, the soil has enough water.'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.tap(find.byTooltip('End call'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Call Simulator'), findsOneWidget);
  });

  testWidgets('when Sarvam is live, no call is shown in the app', (tester) async {
    await _open(tester, 'phone');
    await tester.tap(find.text('Rain tomorrow'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.textContaining('is calling your phone'), findsOneWidget);
    expect(find.text('Incoming call'), findsNothing);
  });
}
