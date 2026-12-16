import 'package:dio/dio.dart';
import '../constants/api_constants.dart';

/// Centralized Dio API client with interceptors.
/// All API calls go through this client.
class ApiClient {
  late final Dio _dio;

  /// [renewToken] signs the device in again and returns the new token. It is
  /// used when the server no longer accepts the saved one.
  ApiClient({String? baseUrl, String? authToken, Future<String?> Function()? renewToken}) {
    _dio = Dio(
      BaseOptions(
        baseUrl: baseUrl ?? ApiConstants.baseUrl,
        connectTimeout: ApiConstants.connectTimeout,
        receiveTimeout: ApiConstants.receiveTimeout,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          if (authToken != null) 'Authorization': 'Bearer $authToken',
        },
      ),
    );

    _dio.interceptors.addAll([
      if (renewToken != null) _RenewInterceptor(this, renewToken),
      _LoggingInterceptor(),
    ]);
  }

  Dio get dio => _dio;

  void updateAuthToken(String? token) {
    if (token != null) {
      _dio.options.headers['Authorization'] = 'Bearer $token';
    } else {
      _dio.options.headers.remove('Authorization');
    }
  }

  // ── GET ──
  Future<Response<T>> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.get<T>(path, queryParameters: queryParameters, options: options);
  }

  // ── POST ──
  Future<Response<T>> post<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.post<T>(path, data: data, queryParameters: queryParameters, options: options);
  }

  // ── PUT ──
  Future<Response<T>> put<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.put<T>(path, data: data, queryParameters: queryParameters, options: options);
  }

  // ── DELETE ──
  Future<Response<T>> delete<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.delete<T>(path, data: data, queryParameters: queryParameters, options: options);
  }

  // ── Multipart Upload (for disease detection images) ──
  Future<Response<T>> uploadFile<T>(
    String path, {
    required String filePath,
    String fieldName = 'file',
    Map<String, dynamic>? extraFields,
    void Function(int, int)? onSendProgress,
  }) async {
    final formData = FormData.fromMap({
      fieldName: await MultipartFile.fromFile(filePath),
      ...?extraFields,
    });

    return _dio.post<T>(
      path,
      data: formData,
      options: Options(
        receiveTimeout: ApiConstants.imageUploadTimeout,
      ),
      onSendProgress: onSendProgress,
    );
  }
}

/// On "401 Unauthorized": sign in again and repeat the request, once.
class _RenewInterceptor extends Interceptor {
  final ApiClient _client;
  final Future<String?> Function() _renew;
  Future<String?>? _running; // several failed requests share one sign-in

  _RenewInterceptor(this._client, this._renew);

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final request = err.requestOptions;
    if (err.response?.statusCode != 401 || request.extra['renewed'] == true) return handler.next(err);
    try {
      final current = _client.dio.options.headers['Authorization'];
      // Another request may have renewed it while this one was on its way.
      if (current == request.headers['Authorization']) {
        final token = await (_running ??= _renew().whenComplete(() => _running = null));
        if (token == null) return handler.next(err);
        _client.updateAuthToken(token);
      }
      request.extra['renewed'] = true;
      request.headers['Authorization'] = _client.dio.options.headers['Authorization'];
      final body = request.data;
      if (body is FormData) request.data = body.clone(); // a sent form cannot be sent again
      handler.resolve(await _client.dio.fetch<dynamic>(request));
    } on DioException catch (e) {
      handler.next(e);
    } catch (_) {
      handler.next(err);
    }
  }
}

/// Logging interceptor for debug builds.
class _LoggingInterceptor extends Interceptor {
  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    assert(() {
      // ignore: avoid_print
      print('→ ${options.method} ${options.uri}');
      return true;
    }());
    handler.next(options);
  }

  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) {
    assert(() {
      // ignore: avoid_print
      print('← ${response.statusCode} ${response.requestOptions.uri}');
      return true;
    }());
    handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    assert(() {
      // ignore: avoid_print
      print('✖ ${err.type} ${err.requestOptions.uri}: ${err.message}');
      return true;
    }());
    handler.next(err);
  }
}
