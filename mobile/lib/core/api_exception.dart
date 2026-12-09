import 'package:dio/dio.dart';

/// A failed API call, already turned into something a person can read.
class ApiException implements Exception {
  const ApiException({
    required this.message,
    this.status,
    this.code,
    this.details,
    this.isNetwork = false,
  });

  final String message;
  final int? status;
  final String? code;
  final Object? details;

  /// True when the server could not be reached at all (offline, refused, timeout).
  final bool isNetwork;

  static const String _cantReach =
      "Can't reach the server. Check your connection and try again.";

  factory ApiException.fromDio(DioException e) {
    final t = e.type;
    if (t == DioExceptionType.connectionTimeout ||
        t == DioExceptionType.sendTimeout ||
        t == DioExceptionType.receiveTimeout) {
      return const ApiException(
        message: 'The server took too long to respond. Please try again.',
        isNetwork: true,
      );
    }
    if (t == DioExceptionType.connectionError) {
      return const ApiException(message: _cantReach, isNetwork: true);
    }
    if (t == DioExceptionType.cancel) {
      return const ApiException(message: 'The request was cancelled.');
    }

    final res = e.response;
    if (res == null) {
      return const ApiException(message: _cantReach, isNetwork: true);
    }

    final status = res.statusCode;
    String? code;
    String? message;
    Object? details;
    final data = res.data;
    if (data is Map) {
      final err = data['error'];
      if (err is Map) {
        final c = err['code'];
        final m = err['message'];
        if (c is String) code = c;
        if (m is String && m.trim().isNotEmpty) message = m;
        details = err['details'];
      }
    }

    if (status == 429) {
      return ApiException(
        message: 'Too many attempts. Please wait a few minutes and try again.',
        status: status,
        code: code,
      );
    }
    if (status != null && status >= 500) {
      return ApiException(
        message: 'The server ran into a problem. Please try again shortly.',
        status: status,
        code: code,
      );
    }
    return ApiException(
      message: message ?? 'Something went wrong (HTTP $status).',
      status: status,
      code: code,
      details: details,
    );
  }

  @override
  String toString() => 'ApiException($status, $code, $message)';
}