import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:krushisarthi/app/providers.dart';
import 'package:krushisarthi/core/network/api_client.dart';
import 'package:krushisarthi/features/soil_monitoring/soil_probe_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

// A real response from the server (backend/app/api/sensors.py), simulator after "Nitrogen used up".
const _live = r'''{"farm_id": "e904f902-bc3a-4ee2-ad75-f330b34438e1", "farm_name": "Test farm", "mode": "simulated", "link": "live", "last_reading_at": "2026-12-17T07:32:59.149537+00:00", "interval_seconds": 5, "fault": null, "latest": {"measured_at": "2026-12-17T07:32:59.149537+00:00", "source": "simulated", "moisture": 35.4, "temperature": 29.8, "ph": 7.4, "ec": 392.0, "nitrogen": 112.0, "phosphorus": 15.0, "potassium": 163.0}, "calibrated": false, "health": {"overall": "Needs attention", "status": "attention", "summary": "Nitrogen low.", "checks": [{"key": "nitrogen", "name": "Nitrogen (N)", "value": 112.0, "shown": "251 kg/ha", "level": "Low", "status": "attention", "note": "Nitrogen is low: leaves may turn pale yellow. Add nitrogen in split doses; ask your KVK how much."}, {"key": "phosphorus", "name": "Phosphorus (P)", "value": 15.0, "shown": "34 kg/ha", "level": "High", "status": "good", "note": "Plenty in the soil. You can use less of this fertilizer."}, {"key": "potassium", "name": "Potassium (K)", "value": 163.0, "shown": "365 kg/ha", "level": "High", "status": "good", "note": "Plenty in the soil. You can use less of this fertilizer."}, {"key": "ph", "name": "pH", "value": 7.4, "shown": "7.4", "level": "Normal", "status": "good", "note": "Good for almost every crop."}, {"key": "moisture", "name": "Moisture", "value": 35.4, "shown": "35%", "level": "Good", "status": "good", "note": "Enough water for the roots. No need to irrigate now."}, {"key": "ec", "name": "Salt (EC)", "value": 392.0, "shown": "392 µS/cm", "level": "Normal", "status": "good", "note": "Salt level is safe."}, {"key": "temperature", "name": "Soil temperature", "value": 29.8, "shown": "29.8°C", "level": "Normal", "status": "good", "note": "Fine for roots."}]}, "history": [{"t": "2026-12-17T07:32:35.124163+00:00", "moisture": 34.8, "ph": 7.4, "n": 379, "p": 358}, {"t": "2026-12-17T07:32:41.149537+00:00", "moisture": 34.5, "ph": 7.4, "n": 336, "p": 363}, {"t": "2026-12-17T07:32:47.149537+00:00", "moisture": 34.6, "ph": 7.4, "n": 298, "p": 363}], "event": "low_n", "events": [{"id": "healthy", "label": "Healthy field", "about": "Soil back to a well-kept field."}, {"id": "dry", "label": "Dry spell", "about": "No rain or irrigation for many days."}, {"id": "irrigate", "label": "Irrigate", "about": "The farmer irrigated the field."}, {"id": "rain", "label": "Heavy rain", "about": "Very heavy rain: the field floods and some nitrogen washes out."}, {"id": "low_n", "label": "Nitrogen used up", "about": "The crop has used up most of the nitrogen."}, {"id": "fertilizer", "label": "Add fertilizer", "about": "NPK fertilizer was added."}, {"id": "poor", "label": "Worn-out soil", "about": "Years of the same crop without manure: N, P and K are all low."}, {"id": "acidic", "label": "Acidic soil", "about": "The soil has turned acidic."}, {"id": "salty", "label": "Salty soil", "about": "Salt from saline irrigation water has built up."}, {"id": "fault", "label": "Probe pulled out", "about": "The probe is out of the soil, so it reads zero."}]}''';

class _FakeApi extends ApiClient {
  final sent = <(String, dynamic)>[];

  @override
  Future<Response<T>> get<T>(String path, {Map<String, dynamic>? queryParameters, Options? options}) async =>
      Response<T>(requestOptions: RequestOptions(path: path), data: jsonDecode(_live) as T);

  @override
  Future<Response<T>> post<T>(String path, {dynamic data, Map<String, dynamic>? queryParameters, Options? options}) async {
    sent.add((path, data));
    final body = jsonDecode(_live) as Map<String, dynamic>..['event'] = (data as Map)['event'];
    return Response<T>(requestOptions: RequestOptions(path: path), data: body as T);
  }
}

void main() {
  testWidgets('live probe shows health, reasons and simulator buttons', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    SharedPreferences.setMockInitialValues({'demo_mode': false});
    final prefs = await SharedPreferences.getInstance();
    final api = _FakeApi();
    await tester.pumpWidget(ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        apiClientProvider.overrideWith((ref) async => api),
        activeFarmProvider.overrideWith((ref) => null),
      ],
      child: const MaterialApp(home: SoilProbeScreen()),
    ));
    final container = ProviderScope.containerOf(tester.element(find.byType(SoilProbeScreen)));
    if (container.read(demoModeProvider)) {
      container.read(demoModeProvider.notifier).toggle();
    }
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('Simulated probe'), findsOneWidget);
    expect(find.text('Needs attention'), findsOneWidget);
    expect(find.text('Nitrogen low.'), findsOneWidget);
    expect(find.text('Nitrogen (N)'), findsOneWidget);

    final chip = find.widgetWithText(ChoiceChip, 'Add fertilizer');
    await tester.scrollUntilVisible(chip, 300);
    await tester.ensureVisible(chip);
    await tester.pump();
    await tester.tap(chip);
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(api.sent.last.$2, {'farm_id': null, 'event': 'fertilizer'});
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox()); // stops the screen's timers
  });
}
