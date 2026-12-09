import 'package:dio/dio.dart';

import '../../core/api_exception.dart';
import 'menu_models.dart';

/// Public, no-login endpoints: the menu and the cafe info.
class MenuRepository {
  MenuRepository(this._dio);

  final Dio _dio;

  Future<MenuData> fetchMenu() => _guard(() async {
        final res = await _dio.get<Map<String, dynamic>>('/api/menu');
        final data = res.data;
        if (data == null) throw const FormatException('Empty menu response');
        return MenuData.fromJson(data);
      });

  Future<CafeInfo> fetchCafe() => _guard(() async {
        final res = await _dio.get<Map<String, dynamic>>('/api/cafe');
        final data = res.data;
        if (data == null) throw const FormatException('Empty cafe response');
        return CafeInfo.fromJson(data);
      });

  Future<T> _guard<T>(Future<T> Function() run) async {
    try {
      return await run();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    } on FormatException {
      throw const ApiException(
        message: 'The server sent an unexpected response. Please try again.',
      );
    } on TypeError {
      throw const ApiException(
        message: 'The server sent an unexpected response. Please try again.',
      );
    }
  }
}
