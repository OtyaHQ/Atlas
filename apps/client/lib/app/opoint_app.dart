import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;

import '../features/auth/data/oid_auth_repository.dart';
import '../features/auth/presentation/sign_in_screen.dart';
import '../features/workspace/presentation/workspace_access_gate.dart';
import 'opoint_theme.dart';

class OpointApp extends StatefulWidget {
  const OpointApp({
    this.authRepository,
    super.key,
  });

  final OpointSessionRepository? authRepository;

  @override
  State<OpointApp> createState() => _OpointAppState();
}

class _OpointAppState extends State<OpointApp> {
  late final OpointSessionRepository _authRepository =
      widget.authRepository ??
      OidAuthRepository(
        tokenStore: SecureSessionTokenStore(),
        client: http.Client(),
      );

  OpointSession? _session;
  String? _authError;
  bool _loading = !kIsWeb;

  @override
  void initState() {
    super.initState();
    if (!kIsWeb) {
      _restoreSession();
    }
  }

  Future<void> _restoreSession() async {
    try {
      final session = await _authRepository.restoreSession();
      if (!mounted) return;
      setState(() {
        _session = session;
        _authError = null;
        _loading = false;
      });
    } on OpointAuthException catch (error) {
      if (!mounted) return;
      setState(() {
        _authError = error.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _authError = 'Could not verify the saved Otya ID session.';
        _loading = false;
      });
    }
  }

  Future<OpointSession> _signIn(
    String identifier,
    String password, {
    String? totpCode,
    String? recoveryCode,
  }) async {
    final session = await _authRepository.signIn(
      identifier: identifier,
      password: password,
      totpCode: totpCode,
      recoveryCode: recoveryCode,
    );
    if (mounted) {
      setState(() {
        _session = session;
        _authError = null;
      });
    }
    return session;
  }

  Future<OpointSession> _acceptInvitation(String token) async {
    final session = await _authRepository.acceptInvitation(token);
    if (mounted) {
      setState(() {
        _session = session;
        _authError = null;
      });
    }
    return session;
  }

  Future<void> _signOut() async {
    await _authRepository.signOut();
    if (!mounted) return;
    setState(() {
      _session = null;
      _authError = null;
    });
  }

  Widget _home() {
    if (kIsWeb) return const BrowserSessionPendingScreen();

    if (_loading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(),
        ),
      );
    }

    final session = _session;
    if (session == null) {
      return SignInScreen(
        initialError: _authError,
        onSignIn: _signIn,
        onRequestPasswordReset: (email) =>
            _authRepository.requestPasswordReset(email: email),
        onResetPassword: (email, otp, newPassword) =>
            _authRepository.resetPassword(
          email: email,
          otp: otp,
          newPassword: newPassword,
        ),
      );
    }

    return WorkspaceAccessGate(
      session: session,
      authRepository: _authRepository,
      onSignOut: _signOut,
      onAcceptInvitation: _acceptInvitation,
    );
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Opoint Workspace',
      debugShowCheckedModeBanner: false,
      theme: OpointTheme.light(),
      darkTheme: OpointTheme.dark(),
      themeMode: ThemeMode.system,
      home: _home(),
    );
  }
}
