import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:krushisarthi/core/network/api_client.dart';

void main() {
  test('an old sign-in is renewed and the request is repeated once', () async {
    final server = await HttpServer.bind('127.0.0.1', 0);
    final seen = <String>[];
    server.listen((r) async {
      final body = await utf8.decoder.bind(r).join();
      final auth = r.headers.value('authorization');
      seen.add('$auth $body');
      r.response.statusCode = auth == 'Bearer new' && r.uri.path == '/farms' ? 201 : 401;
      r.response.headers.contentType = ContentType.json;
      r.response.write('{"ok":true}');
      await r.response.close();
    });
    var renewals = 0;
    final api = ApiClient(
      baseUrl: 'http://127.0.0.1:${server.port}',
      authToken: 'old',
      renewToken: () async {
        renewals++;
        return 'new';
      },
    );
    final both = await Future.wait([
      api.post<Map<String, dynamic>>('/farms', data: {'name': 'A'}),
      api.post<Map<String, dynamic>>('/farms', data: {'name': 'B'}),
    ]);
    expect(both.map((r) => r.statusCode), [201, 201]);
    expect(renewals, 1);
    expect(seen.where((s) => s == 'Bearer new {"name":"A"}').length, 1);

    // Still refused after renewing: give up instead of looping.
    await expectLater(api.get<dynamic>('/closed'), throwsException);
    expect(renewals, 2);
    await server.close(force: true);
  });
}
