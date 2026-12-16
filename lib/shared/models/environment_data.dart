/// Environmental monitoring data model.
class EnvironmentData {
  final double temperature;
  final double humidity;
  final double rainfall;
  final double windSpeed;
  final String? temperatureStatus;
  final String? humidityStatus;
  final DateTime updatedAt;
  final List<RainDay> rainOutlook;

  const EnvironmentData({
    required this.temperature,
    required this.humidity,
    required this.rainfall,
    required this.windSpeed,
    this.temperatureStatus,
    this.humidityStatus,
    required this.updatedAt,
    this.rainOutlook = const [],
  });

  factory EnvironmentData.fromJson(Map<String, dynamic> json) {
    return EnvironmentData(
      temperature: (json['temperature'] as num).toDouble(),
      humidity: (json['humidity'] as num).toDouble(),
      rainfall: (json['rainfall'] as num).toDouble(),
      windSpeed: (json['wind_speed'] as num).toDouble(),
      temperatureStatus: json['temperature_status'] as String?,
      humidityStatus: json['humidity_status'] as String?,
      updatedAt: DateTime.parse(json['updated_at'] as String),
      rainOutlook: [
        for (final d in json['rain_outlook'] as List<dynamic>? ?? const []) RainDay.fromJson(d as Map<String, dynamic>),
      ],
    );
  }

  Map<String, dynamic> toJson() => {
    'temperature': temperature,
    'humidity': humidity,
    'rainfall': rainfall,
    'wind_speed': windSpeed,
    'temperature_status': temperatureStatus,
    'humidity_status': humidityStatus,
    'updated_at': updatedAt.toIso8601String(),
  };
}

/// One day of the rain forecast, compared across several weather models.
class RainDay {
  final DateTime date;
  final String level; // none, possible, likely
  final double mm;

  const RainDay({required this.date, required this.level, required this.mm});

  factory RainDay.fromJson(Map<String, dynamic> json) => RainDay(
        date: DateTime.parse(json['date'] as String),
        level: json['level'] as String,
        mm: (json['mm'] as num).toDouble(),
      );

  String get words => switch (level) {
        'likely' => 'Rain likely, about ${mm < 1 ? 1 : mm.round()} mm',
        'possible' => 'Rain possible, not certain',
        _ => 'No rain expected',
      };
}

/// Historical environment data point for charting.
class EnvironmentHistoryPoint {
  final DateTime timestamp;
  final double value;

  const EnvironmentHistoryPoint({required this.timestamp, required this.value});

  factory EnvironmentHistoryPoint.fromJson(Map<String, dynamic> json) {
    return EnvironmentHistoryPoint(
      timestamp: DateTime.parse(json['timestamp'] as String),
      value: (json['value'] as num).toDouble(),
    );
  }
}

/// Environment alert from backend.
class EnvironmentAlert {
  final String title;
  final String message;
  final String severity; // 'warning', 'danger', 'info'
  final DateTime timestamp;

  const EnvironmentAlert({
    required this.title,
    required this.message,
    required this.severity,
    required this.timestamp,
  });

  factory EnvironmentAlert.fromJson(Map<String, dynamic> json) {
    return EnvironmentAlert(
      title: json['title'] as String,
      message: json['message'] as String,
      severity: json['severity'] as String? ?? 'warning',
      timestamp: DateTime.parse(json['timestamp'] as String),
    );
  }
}
