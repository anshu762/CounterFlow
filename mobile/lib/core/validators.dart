final RegExp _phoneBody = RegExp(r'^[6-9]\d{9}$');
final RegExp _emailShape = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// Returns "+91XXXXXXXXXX" or null when the input is not a valid Indian mobile.
String? normalizePhone(String input) {
  var s = input.replaceAll(RegExp(r'[\s\-()]'), '');
  if (s.startsWith('+91')) {
    s = s.substring(3);
  } else if (s.length == 12 && s.startsWith('91')) {
    s = s.substring(2);
  } else if (s.length == 11 && s.startsWith('0')) {
    s = s.substring(1);
  }
  return _phoneBody.hasMatch(s) ? '+91$s' : null;
}

/// Login identifier: an email (lower-cased) or a normalized phone. Null if invalid.
String? normalizeIdentifier(String input) {
  final s = input.trim();
  if (s.contains('@')) {
    final email = s.toLowerCase();
    return _emailShape.hasMatch(email) && email.length <= 254 ? email : null;
  }
  return normalizePhone(s);
}

String? validateName(String? value) {
  final s = (value ?? '').trim();
  if (s.isEmpty) return 'Enter your name';
  if (s.length < 2) return 'Name must be at least 2 characters';
  if (s.length > 80) return 'Name must be 80 characters or fewer';
  return null;
}

String? validatePhone(String? value) {
  final s = (value ?? '').trim();
  if (s.isEmpty) return 'Enter your mobile number';
  return normalizePhone(s) == null ? 'Enter a valid 10-digit mobile number' : null;
}

String? validateOptionalEmail(String? value) {
  final s = (value ?? '').trim();
  if (s.isEmpty) return null;
  return _emailShape.hasMatch(s) && s.length <= 254
      ? null
      : 'Enter a valid email or leave it blank';
}

String? validateLoginIdentifier(String? value) {
  final s = (value ?? '').trim();
  if (s.isEmpty) return 'Enter your phone number or email';
  return normalizeIdentifier(s) == null ? 'Enter a valid phone number or email' : null;
}

String? validateNewPassword(String? value) {
  final s = value ?? '';
  if (s.isEmpty) return 'Enter a password';
  if (s.length < 8) return 'Use at least 8 characters';
  if (s.length > 72) return 'Use 72 characters or fewer';
  if (!RegExp(r'[A-Za-z]').hasMatch(s)) return 'Include at least one letter';
  if (!RegExp(r'\d').hasMatch(s)) return 'Include at least one number';
  return null;
}