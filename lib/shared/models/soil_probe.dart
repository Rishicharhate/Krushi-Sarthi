/// Live soil probe view (backend/app/api/sensors.py, GET /api/sensors/live).
/// The same shape whether the readings come from the simulator or a real probe.
class SoilProbeView {
  final String farmName;
  final String mode; // simulated | device
  final String link; // live | offline | waiting
  final DateTime? lastReadingAt;
  final int intervalSeconds;
  final String? fault;
  final bool calibrated;
  final ProbeHealth health;
  final List<ProbePoint> history;
  final String? event;
  final List<ProbeEvent> events;

  const SoilProbeView({
    required this.farmName,
    required this.mode,
    required this.link,
    required this.lastReadingAt,
    required this.intervalSeconds,
    required this.fault,
    required this.calibrated,
    required this.health,
    required this.history,
    required this.event,
    required this.events,
  });

  bool get simulated => mode == 'simulated';

  factory SoilProbeView.fromJson(Map<String, dynamic> j) => SoilProbeView(
        farmName: j['farm_name'] as String? ?? '',
        mode: j['mode'] as String,
        link: j['link'] as String,
        lastReadingAt: j['last_reading_at'] == null ? null : DateTime.parse(j['last_reading_at'] as String),
        intervalSeconds: (j['interval_seconds'] as num?)?.toInt() ?? 5,
        fault: j['fault'] as String?,
        calibrated: j['calibrated'] as bool? ?? false,
        health: ProbeHealth.fromJson(j['health'] as Map<String, dynamic>),
        history: (j['history'] as List? ?? []).map((e) => ProbePoint.fromJson(e as Map<String, dynamic>)).toList(),
        event: j['event'] as String?,
        events: (j['events'] as List? ?? []).map((e) => ProbeEvent.fromJson(e as Map<String, dynamic>)).toList(),
      );
}

class ProbeHealth {
  final String overall; // Healthy | Needs attention | Unhealthy | Waiting for readings
  final String status; // good | attention | bad | unknown
  final String summary;
  final List<ProbeCheck> checks;

  const ProbeHealth({required this.overall, required this.status, required this.summary, required this.checks});

  factory ProbeHealth.fromJson(Map<String, dynamic> j) => ProbeHealth(
        overall: j['overall'] as String,
        status: j['status'] as String,
        summary: j['summary'] as String,
        checks: (j['checks'] as List).map((e) => ProbeCheck.fromJson(e as Map<String, dynamic>)).toList(),
      );
}

class ProbeCheck {
  final String key;
  final String name;
  final String shown;
  final String level;
  final String status;
  final String note;
  final String healthy; // the healthy range, in words
  final String source; // where that range comes from
  final double? goodFrom; // healthy range in the shown unit, for graphs
  final double? goodTo;

  const ProbeCheck({
    required this.key,
    required this.name,
    required this.shown,
    required this.level,
    required this.status,
    required this.note,
    this.healthy = '',
    this.source = '',
    this.goodFrom,
    this.goodTo,
  });

  factory ProbeCheck.fromJson(Map<String, dynamic> j) => ProbeCheck(
        key: j['key'] as String,
        name: j['name'] as String,
        shown: j['shown'] as String,
        level: j['level'] as String,
        status: j['status'] as String,
        note: j['note'] as String,
        healthy: j['healthy'] as String? ?? '',
        source: j['source'] as String? ?? '',
        goodFrom: (j['good_from'] as num?)?.toDouble(),
        goodTo: (j['good_to'] as num?)?.toDouble(),
      );
}

class ProbePoint {
  final DateTime t;
  final double? moisture;
  final double? n;

  const ProbePoint({required this.t, this.moisture, this.n});

  factory ProbePoint.fromJson(Map<String, dynamic> j) => ProbePoint(
        t: DateTime.parse(j['t'] as String),
        moisture: (j['moisture'] as num?)?.toDouble(),
        n: (j['n'] as num?)?.toDouble(),
      );
}

class ProbeEvent {
  final String id;
  final String label;
  final String about;

  const ProbeEvent({required this.id, required this.label, required this.about});

  factory ProbeEvent.fromJson(Map<String, dynamic> j) =>
      ProbeEvent(id: j['id'] as String, label: j['label'] as String, about: j['about'] as String);
}

/// Where a real probe sends its readings (GET /api/sensors/device).
class ProbeDevice {
  final String url;
  final String deviceKey;
  final String example;

  const ProbeDevice({required this.url, required this.deviceKey, required this.example});

  factory ProbeDevice.fromJson(Map<String, dynamic> j) =>
      ProbeDevice(url: j['url'] as String, deviceKey: j['device_key'] as String, example: j['example'] as String);
}
