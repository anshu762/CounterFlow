import '../auth/auth_models.dart';

// Same rules as the backend (customer-profile.schemas.js), so errors show before sending.
final RegExp _emailRe = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

String? validateProfileName(String? value) {
  final v = (value ?? '').trim();
  if (v.length < 2) return 'Enter your name (at least 2 characters)';
  if (v.length > 80) return 'Name is too long (80 characters at most)';
  return null;
}

/// Blank is allowed: it removes the email.
String? validateProfileEmail(String? value) {
  final v = (value ?? '').trim();
  if (v.isEmpty) return null;
  if (v.length > 254 || !_emailRe.hasMatch(v)) return 'Enter a valid email address';
  return null;
}

String? validateCurrentPassword(String? value) {
  final v = value ?? '';
  if (v.isEmpty) return 'Enter your current password';
  if (v.length > 72) return 'That password is too long';
  return null;
}

String? validateNewPassword(String? value) {
  final v = value ?? '';
  if (v.length < 8) return 'Use at least 8 characters';
  if (v.length > 72) return 'Use at most 72 characters';
  if (!RegExp(r'[A-Za-z]').hasMatch(v)) return 'Include at least one letter';
  if (!RegExp(r'\d').hasMatch(v)) return 'Include at least one number';
  return null;
}

String? validateConfirmPassword(String? value, String newPassword) {
  if ((value ?? '') != newPassword) return 'The passwords do not match';
  return null;
}

/// Only the fields that changed, ready for PATCH /me. A blank email becomes null (removes it).
Map<String, Object?> profileChanges({
  required Customer current,
  required String name,
  required String email,
}) {
  final changes = <String, Object?>{};
  final newName = name.trim();
  if (newName != current.name) changes['name'] = newName;
  final newEmail = email.trim().toLowerCase();
  final oldEmail = (current.email ?? '').toLowerCase();
  if (newEmail != oldEmail) changes['email'] = newEmail.isEmpty ? null : newEmail;
  return changes;
}
