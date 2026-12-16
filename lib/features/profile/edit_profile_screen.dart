import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../app/providers.dart';
import '../../core/constants/api_constants.dart';
import '../../core/widgets/async_value_widget.dart';
import '../../shared/models/farmer_profile.dart';

/// Edit profile screen: loads the saved profile, then shows the form.
class EditProfileScreen extends ConsumerWidget {
  const EditProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Edit Profile')),
      body: AsyncValueWidget(
        value: ref.watch(farmerProfileProvider),
        onRetry: () => ref.invalidate(farmerProfileProvider),
        data: (profile) => _ProfileForm(profile: profile),
      ),
    );
  }
}

class _ProfileForm extends ConsumerStatefulWidget {
  final FarmerProfile profile;

  const _ProfileForm({required this.profile});

  @override
  ConsumerState<_ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends ConsumerState<_ProfileForm> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.profile.name);
  late final _mobile = TextEditingController(text: widget.profile.mobile);
  late final _village = TextEditingController(text: widget.profile.village);
  late final _district = TextEditingController(text: widget.profile.district);
  late final _state = TextEditingController(text: widget.profile.state);
  late String _language = widget.profile.language;
  late bool _callsAllowed = widget.profile.callsAllowed;
  bool _saving = false;

  @override
  void dispose() {
    for (final c in [_name, _mobile, _village, _district, _state]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final messenger = ScaffoldMessenger.of(context);
    if (ref.read(demoModeProvider)) {
      messenger.showSnackBar(const SnackBar(content: Text('Turn off Demo Mode to save your profile')));
      return;
    }
    setState(() => _saving = true);
    var message = 'Profile updated successfully';
    var saved = false;
    try {
      final api = await ref.read(apiClientProvider.future);
      await api.put(ApiConstants.profile, data: {
        'name': _name.text.trim(),
        'mobile': _mobile.text.trim(),
        'village': _village.text.trim(),
        'district': _district.text.trim(),
        'state': _state.text.trim(),
        'language': _language,
        'calls_allowed': _callsAllowed,
      });
      saved = true;
    } on DioException catch (e) {
      final body = e.response?.data;
      final detail = body is Map ? body['detail'] : null;
      message = detail is String ? detail : 'Could not save. Please try again.';
    } catch (_) {
      message = 'Could not save. Please try again.';
    }
    if (!mounted) return;
    setState(() => _saving = false);
    messenger.showSnackBar(SnackBar(content: Text(message)));
    if (saved) {
      ref.invalidate(farmerProfileProvider);
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextFormField(
            controller: _name,
            decoration: const InputDecoration(labelText: 'Full Name', prefixIcon: Icon(Icons.person_rounded)),
            validator: (v) => (v == null || v.trim().isEmpty) ? 'Please enter your name' : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _mobile,
            decoration: const InputDecoration(labelText: 'Mobile Number', prefixIcon: Icon(Icons.phone_rounded)),
            keyboardType: TextInputType.phone,
            validator: (v) => (v == null || v.trim().isEmpty) ? 'Please enter your mobile number' : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _village,
            decoration: const InputDecoration(labelText: 'Village', prefixIcon: Icon(Icons.location_on_rounded)),
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _district,
            decoration: const InputDecoration(labelText: 'District', prefixIcon: Icon(Icons.map_rounded)),
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _state,
            decoration: const InputDecoration(labelText: 'State', prefixIcon: Icon(Icons.flag_rounded)),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: _language,
            decoration: const InputDecoration(labelText: 'Call language', prefixIcon: Icon(Icons.language_rounded)),
            items: const [
              DropdownMenuItem(value: 'Marathi', child: Text('मराठी')),
              DropdownMenuItem(value: 'Hindi', child: Text('हिन्दी')),
              DropdownMenuItem(value: 'English', child: Text('English')),
            ],
            onChanged: (v) => setState(() => _language = v ?? _language),
          ),
          const SizedBox(height: 8),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Allow AI phone calls'),
            subtitle: const Text(
              'I agree to get AI calls about weather danger, crop damage and my farm. '
              'Calls may be transcribed. I can turn this off any time.',
            ),
            value: _callsAllowed,
            onChanged: (v) => setState(() => _callsAllowed = v),
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _saving ? null : _save,
            child: Text(_saving ? 'Saving...' : 'Save'),
          ),
        ],
      ),
    );
  }
}
