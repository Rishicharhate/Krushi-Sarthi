import 'dart:async';

import 'package:dio/dio.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../../app/theme/app_colors.dart';
import '../../core/constants/api_constants.dart';
import '../../shared/models/soil_probe.dart';

/// Live soil probe: readings every few seconds, health verdict with reasons,
/// and (while simulated) buttons that change the pretend field.
/// See docs/SOIL_SENSOR.md for how a real probe replaces the simulator.
class SoilProbeScreen extends ConsumerStatefulWidget {
  const SoilProbeScreen({super.key});

  @override
  ConsumerState<SoilProbeScreen> createState() => _SoilProbeScreenState();
}

class _SoilProbeScreenState extends ConsumerState<SoilProbeScreen> {
  SoilProbeView? _view;
  String? _error;
  Timer? _poll;
  Timer? _clock;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {}); // keeps "updated 3 s ago" ticking
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _clock?.cancel();
    super.dispose();
  }

  String? get _farmId => ref.read(activeFarmProvider)?.id;

  void _schedule(int seconds) {
    _poll?.cancel();
    _poll = Timer(Duration(seconds: seconds.clamp(2, 60)), _load);
  }

  Future<void> _load() async {
    if (ref.read(demoModeProvider)) {
      setState(() => _error = 'The live soil probe needs the server. Turn off demo mode in Settings.');
      return;
    }
    try {
      final api = await ref.read(apiClientProvider.future);
      final r = await api.get<Map<String, dynamic>>(
        ApiConstants.sensorsLive,
        queryParameters: {'farm_id': ?_farmId},
      );
      if (!mounted) return;
      final view = SoilProbeView.fromJson(r.data!);
      setState(() {
        _view = view;
        _error = null;
      });
      _schedule(view.simulated ? view.intervalSeconds : 30);
    } on DioException catch (e) {
      if (!mounted) return;
      final data = e.response?.data;
      setState(() => _error = data is Map && data['detail'] != null ? '${data['detail']}' : 'Could not reach the server.');
      _schedule(10);
    }
  }

  Future<void> _event(String id) async {
    setState(() => _busy = true);
    try {
      final api = await ref.read(apiClientProvider.future);
      final r = await api.post<Map<String, dynamic>>(
        ApiConstants.sensorsSimulator,
        data: {'farm_id': _farmId, 'event': id},
      );
      if (mounted) setState(() => _view = SoilProbeView.fromJson(r.data!));
    } on DioException {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not reach the server.')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final view = _view;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Live Soil Probe'),
        actions: [
          IconButton(
            icon: const Icon(Icons.help_outline_rounded),
            tooltip: 'How this works',
            onPressed: () => _showHow(context),
          ),
        ],
      ),
      body: view == null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: _error == null
                    ? const CircularProgressIndicator()
                    : Text(_error!, textAlign: TextAlign.center),
              ),
            )
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _SourceCard(view: view, error: _error),
                  const SizedBox(height: 12),
                  if (view.fault != null) ...[
                    _FaultCard(fault: view.fault!),
                    const SizedBox(height: 12),
                  ],
                  _HealthCard(health: view.health),
                  const SizedBox(height: 12),
                  for (final c in view.health.checks) _CheckTile(check: c),
                  const SizedBox(height: 12),
                  if (view.history.length > 2) _TrendCard(points: view.history, checks: view.health.checks),
                  const SizedBox(height: 12),
                  if (view.simulated) _SimulatorCard(view: view, busy: _busy, onEvent: _event),
                  const SizedBox(height: 12),
                  TextButton.icon(
                    onPressed: () => _showDevice(context),
                    icon: const Icon(Icons.memory_rounded, size: 18),
                    label: Text(view.simulated
                        ? 'For hardware only: connect a real probe (not needed for the simulator)'
                        : 'Real probe details'),
                  ),
                  const SizedBox(height: 24),
                ],
              ),
            ),
    );
  }

  void _showHow(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => const _HowSheet(),
    );
  }

  Future<void> _showDevice(BuildContext context) async {
    try {
      final api = await ref.read(apiClientProvider.future);
      final r = await api.get<Map<String, dynamic>>(ApiConstants.sensorsDevice, queryParameters: {'farm_id': ?_farmId});
      if (!context.mounted) return;
      final device = ProbeDevice.fromJson(r.data!);
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (context) => _DeviceSheet(device: device),
      );
    } on DioException {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not reach the server.')));
      }
    }
  }
}

Color _statusColor(String status) => switch (status) {
      'good' => AppColors.statusHealthy,
      'attention' => AppColors.statusAttention,
      'bad' => AppColors.statusCritical,
      _ => Colors.grey,
    };

String _ago(DateTime? t) {
  if (t == null) return 'no reading yet';
  final s = DateTime.now().difference(t.toLocal()).inSeconds;
  if (s < 5) return 'just now';
  if (s < 60) return '$s s ago';
  if (s < 3600) return '${s ~/ 60} min ago';
  return '${s ~/ 3600} h ago';
}

class _SourceCard extends StatelessWidget {
  final SoilProbeView view;
  final String? error;

  const _SourceCard({required this.view, this.error});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final live = view.link == 'live' && error == null;
    final label = view.simulated ? 'Simulated probe' : 'Real probe';
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Icon(view.simulated ? Icons.science_rounded : Icons.sensors_rounded,
                color: view.simulated ? AppColors.harvestGold : AppColors.primaryGreen, size: 30),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(label, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 2),
                  Text(
                    view.simulated
                        ? 'Stands in until a real probe is connected. Same data path.'
                        : 'Readings from the probe in ${view.farmName}.${view.calibrated ? ' Calibrated to a lab test.' : ''}',
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.circle, size: 10, color: live ? AppColors.statusHealthy : AppColors.statusCritical),
                    const SizedBox(width: 4),
                    Text(error != null ? 'No server' : view.link == 'offline' ? 'Offline' : 'Live',
                        style: theme.textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w700)),
                  ],
                ),
                const SizedBox(height: 2),
                Text(_ago(view.lastReadingAt), style: theme.textTheme.bodySmall),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _FaultCard extends StatelessWidget {
  final String fault;

  const _FaultCard({required this.fault});

  @override
  Widget build(BuildContext context) {
    return Card(
      color: AppColors.statusCriticalBg,
      child: ListTile(
        leading: const Icon(Icons.report_problem_rounded, color: AppColors.statusCritical),
        title: const Text('Probe problem, not a soil problem'),
        subtitle: Text('Last reading was impossible ($fault). Check that the probe is in the soil and the wires are tight. '
            'The health below is from the last good reading.'),
      ),
    );
  }
}

class _HealthCard extends StatelessWidget {
  final ProbeHealth health;

  const _HealthCard({required this.health});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = _statusColor(health.status);
    return Card(
      color: color.withValues(alpha: 0.12),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          children: [
            Icon(
              switch (health.status) {
                'good' => Icons.check_circle_rounded,
                'attention' => Icons.warning_rounded,
                'bad' => Icons.dangerous_rounded,
                _ => Icons.hourglass_empty_rounded,
              },
              color: color,
              size: 40,
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Soil health', style: theme.textTheme.bodyMedium),
                  Text(health.overall, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800, color: color)),
                  const SizedBox(height: 4),
                  Text(health.summary, style: theme.textTheme.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CheckTile extends StatelessWidget {
  final ProbeCheck check;

  const _CheckTile({required this.check});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = _statusColor(check.status);
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: check.source.isEmpty ? null : () => _showWhy(context),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text(check.name, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600))),
                  Text(check.shown, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                  const SizedBox(width: 10),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: color.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(20)),
                    child: Text(check.level, style: theme.textTheme.labelSmall?.copyWith(color: color, fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(check.note, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              if (check.healthy.isNotEmpty) ...[
                const SizedBox(height: 6),
                Row(
                  children: [
                    const Icon(Icons.straighten_rounded, size: 14, color: AppColors.statusHealthy),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text('Healthy: ${check.healthy}',
                          style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600)),
                    ),
                    Text('Why?', style: theme.textTheme.bodySmall?.copyWith(color: AppColors.primaryGreen, fontWeight: FontWeight.w700)),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  void _showWhy(BuildContext context) {
    final theme = Theme.of(context);
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(check.name, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text('Now: ${check.shown} (${check.level})', style: theme.textTheme.bodyLarge),
              const SizedBox(height: 12),
              Text('Healthy range', style: theme.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700)),
              Text(check.healthy, style: theme.textTheme.bodyMedium),
              const SizedBox(height: 12),
              Text('Where this comes from', style: theme.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700)),
              Text(check.source, style: theme.textTheme.bodyMedium),
              const SizedBox(height: 12),
              Text('What to do', style: theme.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700)),
              Text(check.note, style: theme.textTheme.bodyMedium),
            ],
          ),
        ),
      ),
    );
  }
}

class _TrendCard extends StatelessWidget {
  final List<ProbePoint> points;
  final List<ProbeCheck> checks;

  const _TrendCard({required this.points, required this.checks});

  List<FlSpot> _spots(double? Function(ProbePoint) pick) => [
        for (var i = 0; i < points.length; i++)
          if (pick(points[i]) != null) FlSpot(i.toDouble(), pick(points[i])!),
      ];

  /// A round step so the axis shows 3 or 4 clean numbers: 50, 100, 200...
  static double _step(double span) {
    final raw = span / 3;
    var mag = 1.0;
    while (mag * 10 <= raw) {
      mag *= 10;
    }
    while (mag > raw) {
      mag /= 10;
    }
    for (final m in [1, 2, 5, 10]) {
      if (m * mag >= raw) return m * mag;
    }
    return 10 * mag;
  }

  ProbeCheck? _check(String key) => checks.where((c) => c.key == key).firstOrNull;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final label = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, fontSize: 11);

    Widget chart(String title, List<FlSpot> spots, Color color, ProbeCheck? check) {
      final lines = [check?.goodFrom, check?.goodTo].whereType<double>().toList();
      final ys = [...spots.map((s) => s.y), ...lines];
      var lo = ys.reduce((a, b) => a < b ? a : b), hi = ys.reduce((a, b) => a > b ? a : b);
      if (hi - lo < 1) hi = lo + 1;
      final step = _step(hi - lo);
      final minY = (lo / step).floor() * step, maxY = (hi / step).ceil() * step;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w700)),
          if (check != null && check.healthy.isNotEmpty)
            Text('Green dashed line: healthy ${check.healthy}', style: label),
          const SizedBox(height: 10),
          SizedBox(
            height: 120,
            child: LineChart(
              LineChartData(
                minY: minY,
                maxY: maxY,
                clipData: const FlClipData.all(),
                gridData: FlGridData(
                  drawVerticalLine: false,
                  horizontalInterval: step,
                  getDrawingHorizontalLine: (_) =>
                      FlLine(color: theme.colorScheme.outlineVariant.withValues(alpha: 0.4), strokeWidth: 1),
                ),
                borderData: FlBorderData(show: false),
                titlesData: FlTitlesData(
                  topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                  rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                  bottomTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                  leftTitles: AxisTitles(
                    sideTitles: SideTitles(
                      showTitles: true,
                      reservedSize: 38,
                      interval: step,
                      getTitlesWidget: (value, meta) => SideTitleWidget(
                        meta: meta,
                        child: Text(value.toStringAsFixed(step < 1 ? 1 : 0), style: label),
                      ),
                    ),
                  ),
                ),
                extraLinesData: ExtraLinesData(horizontalLines: [
                  for (final y in lines)
                    HorizontalLine(y: y, color: AppColors.statusHealthy, strokeWidth: 1.5, dashArray: [5, 4]),
                ]),
                lineTouchData: const LineTouchData(enabled: false),
                lineBarsData: [
                  LineChartBarData(
                    spots: spots,
                    color: color,
                    barWidth: 2.5,
                    isCurved: true,
                    preventCurveOverShooting: true,
                    dotData: const FlDotData(show: false),
                  ),
                ],
              ),
              duration: Duration.zero,
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(left: 38, top: 2),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [Text('older', style: label), Text('now', style: label)],
            ),
          ),
        ],
      );
    }

    final n = _spots((p) => p.n), m = _spots((p) => p.moisture);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Last ${points.length} readings', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            if (n.length > 1) chart('Nitrogen (kg/ha)', n, AppColors.chartNitrogen, _check('nitrogen')),
            if (n.length > 1 && m.length > 1) const SizedBox(height: 20),
            if (m.length > 1) chart('Moisture (%)', m, AppColors.chartMoisture, _check('moisture')),
          ],
        ),
      ),
    );
  }
}

class _SimulatorCard extends StatelessWidget {
  final SoilProbeView view;
  final bool busy;
  final void Function(String) onEvent;

  const _SimulatorCard({required this.view, required this.busy, required this.onEvent});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final current = view.events.where((e) => e.id == view.event).firstOrNull;
    return Card(
      color: AppColors.harvestGold.withValues(alpha: 0.08),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Simulator: change the field', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(
              'Each button changes the pretend field. The probe reads it every ${view.intervalSeconds} seconds, '
              'so the values move over about a minute, like real soil (only faster).',
              style: theme.textTheme.bodySmall,
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final e in view.events)
                  ChoiceChip(
                    label: Text(e.label),
                    selected: e.id == view.event,
                    onSelected: busy ? null : (_) => onEvent(e.id),
                  ),
              ],
            ),
            if (current != null) ...[
              const SizedBox(height: 8),
              Text('Now: ${current.about}', style: theme.textTheme.bodySmall?.copyWith(fontStyle: FontStyle.italic)),
            ],
          ],
        ),
      ),
    );
  }
}

class _HowSheet extends StatelessWidget {
  const _HowSheet();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    Widget step(String n, String text) => Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(radius: 12, child: Text(n, style: const TextStyle(fontSize: 12))),
              const SizedBox(width: 10),
              Expanded(child: Text(text, style: theme.textTheme.bodyMedium)),
            ],
          ),
        );
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('How live monitoring works', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            step('1', 'A probe in the soil measures moisture, temperature, pH, salt (EC) and N, P, K.'),
            step('2', 'It sends them to our server over the internet, every 15 minutes.'),
            step('3', 'The server checks each reading, compares it with Soil Health Card ranges and saves it.'),
            step('4', 'This screen shows the result. If the soil changes, you get an alert.'),
            const Divider(height: 24),
            Text('Why a simulator?', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Text(
              'We do not have a probe yet, so the simulator does step 1. It sends exactly the same message to the '
              'same place a real probe does, and steps 2 to 4 are the same code. When a real probe sends its first '
              'reading, this farm switches to it by itself.',
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 12),
            Text('How accurate is a real probe?', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Text(
              'No probe is perfect. Moisture and temperature are measured directly. Low-cost probes estimate N, P and K, '
              'so we match them once to a lab soil test (Soil Health Card) and repeat that each season.',
              style: theme.textTheme.bodyMedium,
            ),
          ],
        ),
      ),
    );
  }
}

class _DeviceSheet extends StatelessWidget {
  final ProbeDevice device;

  const _DeviceSheet({required this.device});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    Widget copyRow(String label, String value) => ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(label, style: theme.textTheme.bodySmall),
          subtitle: SelectableText(value, style: theme.textTheme.bodyMedium?.copyWith(fontFamily: 'monospace')),
          trailing: IconButton(
            icon: const Icon(Icons.copy_rounded),
            tooltip: 'Copy',
            onPressed: () {
              Clipboard.setData(ClipboardData(text: value));
              ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$label copied')));
            },
          ),
        );
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Connect a real probe', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.harvestGold.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                'Only for a real ESP32 soil probe. The simulator needs nothing from this page: '
                'close it and use the simulator buttons.',
                style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'Put these two values in the probe program (hardware/esp32_soil_probe). The probe sends a POST with this '
              'key in the X-Device-Key header. Its first reading switches this farm from the simulator to the probe.',
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 8),
            copyRow('Address', device.url),
            copyRow('Device key', device.deviceKey),
            copyRow('Message it sends', device.example),
            const SizedBox(height: 4),
            Text('Keep the key private: anyone with it can send readings for this farm.',
                style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }
}
