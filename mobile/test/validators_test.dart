import 'package:counterflow_app/core/validators.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('normalizePhone accepts common formats', () {
    expect(normalizePhone('9876543210'), '+919876543210');
    expect(normalizePhone('98765 43210'), '+919876543210');
    expect(normalizePhone('+91 98765-43210'), '+919876543210');
    expect(normalizePhone('919876543210'), '+919876543210');
    expect(normalizePhone('09876543210'), '+919876543210');
  });

  test('normalizePhone rejects bad numbers', () {
    expect(normalizePhone(''), isNull);
    expect(normalizePhone('98765'), isNull);
    expect(normalizePhone('5876543210'), isNull);
    expect(normalizePhone('98765432101'), isNull);
    expect(normalizePhone('abcdefghij'), isNull);
  });

  test('normalizeIdentifier handles email and phone', () {
    expect(normalizeIdentifier(' Priya@Example.COM '), 'priya@example.com');
    expect(normalizeIdentifier('9876543210'), '+919876543210');
    expect(normalizeIdentifier('priya@'), isNull);
    expect(normalizeIdentifier('12345'), isNull);
  });

  test('validateName enforces 2 to 80 characters', () {
    expect(validateName(null), isNotNull);
    expect(validateName('A'), isNotNull);
    expect(validateName('Al'), isNull);
    expect(validateName(' Al '), isNull);
    expect(validateName('a' * 81), isNotNull);
    expect(validateName('a' * 80), isNull);
  });

  test('validatePhone and validateLoginIdentifier', () {
    expect(validatePhone(''), isNotNull);
    expect(validatePhone('1234567890'), isNotNull);
    expect(validatePhone('9876543210'), isNull);
    expect(validateLoginIdentifier(''), isNotNull);
    expect(validateLoginIdentifier('nope'), isNotNull);
    expect(validateLoginIdentifier('a@b.co'), isNull);
    expect(validateLoginIdentifier('9876543210'), isNull);
  });

  test('validateOptionalEmail allows blank, rejects malformed', () {
    expect(validateOptionalEmail(null), isNull);
    expect(validateOptionalEmail(''), isNull);
    expect(validateOptionalEmail('   '), isNull);
    expect(validateOptionalEmail('a@b.co'), isNull);
    expect(validateOptionalEmail('abc'), isNotNull);
    expect(validateOptionalEmail('a@b'), isNotNull);
    expect(validateOptionalEmail('a b@c.com'), isNotNull);
  });

  test('validateNewPassword mirrors backend rules', () {
    expect(validateNewPassword(''), isNotNull);
    expect(validateNewPassword('abc123'), isNotNull);
    expect(validateNewPassword('abcdefgh'), isNotNull);
    expect(validateNewPassword('12345678'), isNotNull);
    expect(validateNewPassword('abcdefg1'), isNull);
    expect(validateNewPassword('${'a' * 72}1'), isNotNull);
    expect(validateNewPassword('${'a' * 71}1'), isNull);
  });
}