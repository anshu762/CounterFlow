class Customer {
  const Customer({
    required this.id,
    required this.name,
    required this.phone,
    this.email,
  });

  final String id;
  final String name;
  final String phone;
  final String? email;

  factory Customer.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    final name = json['name'];
    final phone = json['phone'];
    if (id == null || name is! String || phone is! String) {
      throw const FormatException('Malformed customer');
    }
    final email = json['email'];
    return Customer(
      id: '$id',
      name: name,
      phone: phone,
      email: email is String && email.isNotEmpty ? email : null,
    );
  }
}

class Session {
  const Session({
    required this.accessToken,
    required this.refreshToken,
    required this.customer,
  });

  final String accessToken;
  final String refreshToken;
  final Customer customer;

  factory Session.fromJson(Map<String, dynamic> json) {
    final access = json['accessToken'];
    final refresh = json['refreshToken'];
    final user = json['user'];
    if (access is! String || refresh is! String || user is! Map<String, dynamic>) {
      throw const FormatException('Malformed session response');
    }
    return Session(
      accessToken: access,
      refreshToken: refresh,
      customer: Customer.fromJson(user),
    );
  }
}