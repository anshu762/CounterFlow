import 'package:counterflow_app/features/auth/auth_models.dart';
import 'package:counterflow_app/features/profile/profile_validation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('name must be 2 to 80 characters', () {
    expect(validateProfileName(null), isNotNull);
    expect(validateProfileName(' A '), isNotNull);
    expect(validateProfileName('Al'), isNull);
    expect(validateProfileName('  Asha Rao  '), isNull);
    expect(validateProfileName('a' * 81), isNotNull);
  });

  test('email may be blank but must be valid when given', () {
    expect(validateProfileEmail(''), isNull);
    expect(validateProfileEmail('   '), isNull);
    expect(validateProfileEmail(null), isNull);
    expect(validateProfileEmail('a@b.co'), isNull);
    expect(validateProfileEmail('bad'), isNotNull);
    expect(validateProfileEmail('a b@c.d'), isNotNull);
    expect(validateProfileEmail('a@b'), isNotNull);
  });

  test('new password follows the backend rule', () {
    expect(validateNewPassword('short1'), isNotNull);
    expect(validateNewPassword('allletters'), isNotNull);
    expect(validateNewPassword('12345678'), isNotNull);
    expect(validateNewPassword('abcdefg1'), isNull);
    expect(validateNewPassword('${'a' * 71}1'), isNull);
    expect(validateNewPassword('${'a' * 72}1'), isNotNull);
  });

  test('current and confirm password checks', () {
    expect(validateCurrentPassword(''), isNotNull);
    expect(validateCurrentPassword(null), isNotNull);
    expect(validateCurrentPassword('x'), isNull);
    expect(validateConfirmPassword('abc12345', 'abc12345'), isNull);
    expect(validateConfirmPassword('abc12346', 'abc12345'), isNotNull);
    expect(validateConfirmPassword(null, 'abc12345'), isNotNull);
  });

  test('only the fields that changed are sent', () {
    const current = Customer(
      id: '1',
      name: 'Asha Rao',
      phone: '+919876543210',
      email: 'Asha@Example.com',
    );
    expect(
      profileChanges(current: current, name: ' Asha Rao ', email: 'asha@example.com'),
      isEmpty,
    );
    expect(
      profileChanges(current: current, name: 'Asha R', email: 'asha@example.com'),
      {'name': 'Asha R'},
    );
    expect(
      profileChanges(current: current, name: 'Asha Rao', email: ' New@Example.com '),
      {'email': 'new@example.com'},
    );
  });

  test('a blank email removes the email, and stays unchanged if there was none', () {
    const withEmail = Customer(id: '1', name: 'Asha Rao', phone: '+91', email: 'a@b.co');
    const without = Customer(id: '1', name: 'Asha Rao', phone: '+91');
    expect(
      profileChanges(current: withEmail, name: 'Asha Rao', email: '  '),
      {'email': null},
    );
    expect(profileChanges(current: without, name: 'Asha Rao', email: ''), isEmpty);
  });
}