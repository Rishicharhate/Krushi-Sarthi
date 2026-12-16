import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../app/providers.dart';
import '../../app/theme/app_colors.dart';
import '../../core/constants/api_constants.dart';
import 'call_screen.dart';

typedef _Service = ({String id, IconData icon, String label, String hint, Color color});

/// Tap a service and the phone rings: KrushiSarthi calls and talks about it.
class SimulatorScreen extends ConsumerStatefulWidget {
  const SimulatorScreen({super.key});

  @override
  ConsumerState<SimulatorScreen> createState() => _SimulatorScreenState();
}

class _SimulatorScreenState extends ConsumerState<SimulatorScreen> {
  static const List<_Service> _real = [
    (id: 'farm', icon: Icons.grass_rounded, label: 'My whole farm', hint: 'Crop, weather, satellite, leaf and price', color: AppColors.primaryGreen),
    (id: 'rain', icon: Icons.umbrella_rounded, label: 'Rain tomorrow', hint: 'Forecast for your farm', color: AppColors.skyBlueDark),
    (id: 'weather', icon: Icons.thermostat_rounded, label: 'Weather now', hint: 'Heat, wind and 3 days of rain', color: AppColors.skyBlueDark),
    (id: 'water', icon: Icons.water_drop_rounded, label: 'Should I water?', hint: 'Asks how your soil feels', color: AppColors.skyBlueDark),
    (id: 'price', icon: Icons.storefront_rounded, label: 'Market price', hint: 'Best mandi rates for your crop', color: AppColors.earthBrown),
    (id: 'satellite', icon: Icons.satellite_alt_rounded, label: 'Field from above', hint: 'Last clear satellite picture', color: AppColors.primaryGreen),
    (id: 'leaf', icon: Icons.eco_rounded, label: 'Leaf disease', hint: 'Your latest leaf photo', color: AppColors.primaryGreen),
    (id: 'scheme', icon: Icons.account_balance_rounded, label: 'Crop insurance', hint: 'What the scheme gives', color: AppColors.earthBrown),
  ];
  static const List<_Service> _practice = [
    (id: 'heavy rain', icon: Icons.thunderstorm_rounded, label: 'Heavy rain', hint: 'Danger warning', color: AppColors.statusCritical),
    (id: 'hail', icon: Icons.ac_unit_rounded, label: 'Hail', hint: 'Danger warning', color: AppColors.statusCritical),
    (id: 'lightning', icon: Icons.bolt_rounded, label: 'Lightning', hint: 'Danger warning', color: AppColors.statusCritical),
    (id: 'flood', icon: Icons.flood_rounded, label: 'Flood', hint: 'Danger warning', color: AppColors.statusCritical),
    (id: 'damage_check', icon: Icons.fact_check_rounded, label: 'Damage check', hint: 'The call next morning', color: AppColors.earthBrown),
    (id: 'claim_reminder', icon: Icons.alarm_rounded, label: 'Claim reminder', hint: '72 hours to report damage', color: AppColors.earthBrown),
  ];

  String? _language; // null until chosen here: then the profile's language is used
  String? _busy;

  Future<void> _tap(_Service s) async {
    if (_busy != null) return;
    final messenger = ScaffoldMessenger.of(context);
    void tell(String text) => messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
    if (ref.read(demoModeProvider)) {
      tell('Turn off Demo Mode in Settings, so the call can use your real farm.');
      return;
    }
    setState(() => _busy = s.id);
    try {
      final api = await ref.read(apiClientProvider.future);
      final r = await api.post<Map<String, dynamic>>(
        ApiConstants.voiceSimulate,
        data: {'service': s.id, if (_language != null) 'language': _language},
      );
      if (!mounted) return;
      if (r.data!['mode'] == 'phone') {
        tell('KrushiSarthi is calling your phone (${r.data!['phone']}). Pick up!');
      } else {
        await Navigator.of(context, rootNavigator: true).push(
          MaterialPageRoute(fullscreenDialog: true, builder: (_) => CallScreen(call: r.data!)),
        );
      }
    } on DioException catch (e) {
      final detail = e.response?.data is Map ? (e.response!.data as Map)['detail'] : null;
      tell(detail is String ? detail : 'Could not reach the server. Please try again.');
    } catch (_) {
      tell('Could not start the call. Please try again.');
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final demo = ref.watch(demoModeProvider);
    final language = _language ?? ref.watch(farmerProfileProvider).valueOrNull?.language ?? 'Marathi';

    return Scaffold(
      appBar: AppBar(title: const Text('Call Simulator')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          Text('Tap a service. Your phone rings and KrushiSarthi talks about your farm.', style: theme.textTheme.bodyLarge),
          const SizedBox(height: 16),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'Marathi', label: Text('मराठी')),
              ButtonSegment(value: 'Hindi', label: Text('हिंदी')),
              ButtonSegment(value: 'English', label: Text('English')),
            ],
            selected: {language},
            onSelectionChanged: (v) => setState(() => _language = v.first),
          ),
          if (demo) ...[
            const SizedBox(height: 16),
            ListTile(
              tileColor: AppColors.statusAttentionBg,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              leading: const Icon(Icons.info_outline_rounded),
              title: const Text('Demo Mode is on'),
              subtitle: const Text('Turn it off in Settings to use your real farm.'),
              onTap: () => context.push('/settings'),
            ),
          ],
          _title(theme, 'Your farm today', 'Real data, right now'),
          ..._real.map(_tile),
          _title(theme, 'Practice', 'A pretend danger. The call says it is only practice, and nothing is saved.'),
          ..._practice.map(_tile),
        ],
      ),
    );
  }

  Widget _title(ThemeData theme, String title, String hint) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 24, 4, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
            Text(hint, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          ],
        ),
      );

  Widget _tile(_Service s) => Card(
        margin: const EdgeInsets.only(bottom: 8),
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          leading: Icon(s.icon, color: s.color, size: 28),
          title: Text(s.label, style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text(s.hint),
          trailing: _busy == s.id
              ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
              : const Icon(Icons.call_rounded, color: AppColors.primaryGreen),
          enabled: _busy == null || _busy == s.id,
          onTap: () => _tap(s),
        ),
      );
}
