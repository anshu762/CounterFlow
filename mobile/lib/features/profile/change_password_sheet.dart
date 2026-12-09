import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../../core/palette.dart';
import '../../core/widgets/app_input.dart';
import 'profile_repository.dart';
import 'profile_validation.dart';

/// Pops with true when the password was changed.
class ChangePasswordSheet extends ConsumerStatefulWidget {
  const ChangePasswordSheet({super.key});

  @override
  ConsumerState<ChangePasswordSheet> createState() => _ChangePasswordSheetState();
}

class _ChangePasswordSheetState extends ConsumerState<ChangePasswordSheet> {
  final _formKey = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _new = TextEditingController();
  final _confirm = TextEditingController();
  bool _show = false;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _new.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving) return;
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final repo = ref.read(profileRepositoryProvider);
    try {
      await repo.changePassword(currentPassword: _current.text, newPassword: _new.text);
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = e.message;
      });
    }
  }

  Widget _toggle() => IconButton(
        tooltip: _show ? 'Hide passwords' : 'Show passwords',
        icon: Icon(_show ? Icons.visibility_off_outlined : Icons.visibility_outlined),
        onPressed: () => setState(() => _show = !_show),
      );

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + inset),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Change password',
                style: TextStyle(
                  fontFamily: displayFont,
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _current,
                enabled: !_saving,
                obscureText: !_show,
                textInputAction: TextInputAction.next,
                validator: validateCurrentPassword,
                decoration: appInputDecoration(
                  label: 'Current password',
                  icon: Icons.lock_outline_rounded,
                  suffix: _toggle(),
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _new,
                enabled: !_saving,
                obscureText: !_show,
                textInputAction: TextInputAction.next,
                validator: (value) =>
                    validateNewPassword(value) ??
                    (value == _current.text ? 'The new password must be different' : null),
                decoration: appInputDecoration(
                  label: 'New password',
                  icon: Icons.lock_reset_rounded,
                  suffix: _toggle(),
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _confirm,
                enabled: !_saving,
                obscureText: !_show,
                textInputAction: TextInputAction.done,
                validator: (value) => validateConfirmPassword(value, _new.text),
                onFieldSubmitted: (_) => _save(),
                decoration: appInputDecoration(
                  label: 'Confirm new password',
                  icon: Icons.check_circle_outline_rounded,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                '8 to 72 characters, with at least one letter and one number.',
                style: TextStyle(color: AppColors.muted, fontSize: 12),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(_error!, style: const TextStyle(color: AppColors.danger)),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _saving ? null : _save,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                child: _saving
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Change password'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}