import 'package:material_ui/material_ui.dart';

import '../data/oid_auth_repository.dart';

typedef OpointSignInCallback = Future<OpointSession> Function(
  String identifier,
  String password, {
  String? totpCode,
  String? recoveryCode,
});

typedef OpointPasswordResetRequest = Future<void> Function(String email);
typedef OpointPasswordReset = Future<void> Function(
  String email,
  String otp,
  String newPassword,
);

class SignInScreen extends StatefulWidget {
  const SignInScreen({
    required this.onSignIn,
    required this.onRequestPasswordReset,
    required this.onResetPassword,
    this.initialError,
    super.key,
  });

  final OpointSignInCallback onSignIn;
  final OpointPasswordResetRequest onRequestPasswordReset;
  final OpointPasswordReset onResetPassword;
  final String? initialError;

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _formKey = GlobalKey<FormState>();
  final _identifierController = TextEditingController();
  final _passwordController = TextEditingController();
  final _secondFactorController = TextEditingController();

  bool _obscurePassword = true;
  bool _submitting = false;
  bool _requiresSecondFactor = false;
  bool _useRecoveryCode = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _error = widget.initialError;
  }

  @override
  void dispose() {
    _identifierController.dispose();
    _passwordController.dispose();
    _secondFactorController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await widget.onSignIn(
        _identifierController.text.trim(),
        _passwordController.text,
        totpCode: _requiresSecondFactor && !_useRecoveryCode
            ? _secondFactorController.text.trim()
            : null,
        recoveryCode: _requiresSecondFactor && _useRecoveryCode
            ? _secondFactorController.text.trim()
            : null,
      );
    } on OpointAuthException catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.message;
        if (error.code == 'TWO_FACTOR_REQUIRED') {
          _requiresSecondFactor = true;
        }
        if (error.code == 'TWO_FACTOR_INVALID') {
          _requiresSecondFactor = true;
          _secondFactorController.clear();
        }
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Sign-in could not be completed. Try again.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _showPasswordRecovery() async {
    await showDialog<void>(
      context: context,
      builder: (context) => _PasswordRecoveryDialog(
        onRequestPasswordReset: widget.onRequestPasswordReset,
        onResetPassword: widget.onResetPassword,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final width = MediaQuery.sizeOf(context).width;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: BoxConstraints(maxWidth: width > 760 ? 460 : 520),
              child: Card(
                elevation: 0,
                color: colors.surface,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(24),
                  side: BorderSide(color: colors.outlineVariant),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(28),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Align(
                          alignment: Alignment.centerLeft,
                          child: Container(
                            width: 48,
                            height: 48,
                            decoration: BoxDecoration(
                              color: colors.primary,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Icon(
                              Icons.storefront_outlined,
                              color: colors.onPrimary,
                            ),
                          ),
                        ),
                        const SizedBox(height: 24),
                        Text(
                          'Sign in to Opoint',
                          style: theme.textTheme.headlineMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.7,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Use your Otya ID. Company access is checked '
                          'separately after sign-in.',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: colors.onSurfaceVariant,
                            height: 1.5,
                          ),
                        ),
                        const SizedBox(height: 24),
                        TextFormField(
                          controller: _identifierController,
                          keyboardType: TextInputType.text,
                          textCapitalization: TextCapitalization.none,
                          autocorrect: false,
                          enableSuggestions: false,
                          textInputAction: TextInputAction.next,
                          autofillHints: const [AutofillHints.username],
                          decoration: const InputDecoration(
                            labelText: 'Otya User ID',
                            hintText: '3id35189',
                            helperText: '3id + five digits; existing legacy IDs are still accepted',
                            prefixIcon: Icon(Icons.badge_outlined),
                          ),
                          validator: (value) {
                            final identifier = value?.trim() ?? '';
                            if (!RegExp(
                              r'^(?:3id[0-9]{5}|2IS[0-9]{8})$',
                              caseSensitive: false,
                            ).hasMatch(identifier)) {
                              return 'Enter 3id followed by five digits';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _passwordController,
                          obscureText: _obscurePassword,
                          textInputAction: _requiresSecondFactor
                              ? TextInputAction.next
                              : TextInputAction.done,
                          autofillHints: const [AutofillHints.password],
                          onFieldSubmitted: (_) {
                            if (!_requiresSecondFactor) _submit();
                          },
                          decoration: InputDecoration(
                            labelText: 'Password',
                            prefixIcon: const Icon(Icons.lock_outline),
                            suffixIcon: IconButton(
                              tooltip: _obscurePassword
                                  ? 'Show password'
                                  : 'Hide password',
                              onPressed: () => setState(
                                () => _obscurePassword = !_obscurePassword,
                              ),
                              icon: Icon(
                                _obscurePassword
                                    ? Icons.visibility_outlined
                                    : Icons.visibility_off_outlined,
                              ),
                            ),
                          ),
                          validator: (value) {
                            if ((value ?? '').isEmpty) {
                              return 'Enter your password';
                            }
                            return null;
                          },
                        ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: _submitting
                                ? null
                                : _showPasswordRecovery,
                            child: const Text('Forgot or set a password?'),
                          ),
                        ),
                        if (_requiresSecondFactor) ...[
                          const SizedBox(height: 14),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  _useRecoveryCode
                                      ? 'Recovery code'
                                      : 'Authenticator code',
                                  style: theme.textTheme.labelLarge?.copyWith(
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              TextButton(
                                onPressed: () => setState(() {
                                  _useRecoveryCode = !_useRecoveryCode;
                                  _secondFactorController.clear();
                                  _error = null;
                                }),
                                child: Text(
                                  _useRecoveryCode
                                      ? 'Use authenticator'
                                      : 'Use recovery code',
                                ),
                              ),
                            ],
                          ),
                          TextFormField(
                            controller: _secondFactorController,
                            keyboardType: TextInputType.text,
                            textInputAction: TextInputAction.done,
                            decoration: InputDecoration(
                              labelText: _useRecoveryCode
                                  ? 'One-time recovery code'
                                  : 'Authenticator code',
                              prefixIcon: const Icon(
                                Icons.verified_user_outlined,
                              ),
                            ),
                            validator: (value) {
                              if (_requiresSecondFactor &&
                                  (value ?? '').trim().isEmpty) {
                                return 'Enter your verification code';
                              }
                              return null;
                            },
                            onFieldSubmitted: (_) => _submit(),
                          ),
                        ],
                        if (_error != null) ...[
                          const SizedBox(height: 16),
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: colors.errorContainer,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              _error!,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: colors.onErrorContainer,
                                height: 1.4,
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: 22),
                        FilledButton(
                          onPressed: _submitting ? null : _submit,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            child: _submitting
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : const Text('Continue'),
                          ),
                        ),
                        const SizedBox(height: 20),
                        const Divider(),
                        const SizedBox(height: 12),
                        Text(
                          'New to Otya?',
                          style: theme.textTheme.labelLarge?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Create an Otya ID through Space or Omy Play, '
                          'verify your email, then ask your company Owner '
                          'or Admin for an Opoint invitation.',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: colors.onSurfaceVariant,
                            height: 1.5,
                          ),
                        ),
                        const SizedBox(height: 8),
                        SelectableText(
                          'space.otya.site',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: colors.primary,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _PasswordRecoveryDialog extends StatefulWidget {
  const _PasswordRecoveryDialog({
    required this.onRequestPasswordReset,
    required this.onResetPassword,
  });

  final OpointPasswordResetRequest onRequestPasswordReset;
  final OpointPasswordReset onResetPassword;

  @override
  State<_PasswordRecoveryDialog> createState() =>
      _PasswordRecoveryDialogState();
}

class _PasswordRecoveryDialogState extends State<_PasswordRecoveryDialog> {
  final _emailController = TextEditingController();
  final _otpController = TextEditingController();
  final _passwordController = TextEditingController();

  String? _email;
  String? _error;
  bool _codeSent = false;
  bool _complete = false;
  bool _busy = false;
  bool _obscurePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _otpController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _sendCode() async {
    if (_busy) return;
    final email = _emailController.text.trim().toLowerCase();
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      setState(() => _error = 'Enter a valid Otya account email address.');
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.onRequestPasswordReset(email);
      if (!mounted) return;
      setState(() {
        _email = email;
        _codeSent = true;
      });
    } on OpointAuthException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Could not send a reset code. Try again.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resetPassword() async {
    if (_busy || _email == null) return;
    final otp = _otpController.text.trim().toUpperCase();
    final password = _passwordController.text;
    if (!RegExp(r'^[A-Z][0-9]{4}$').hasMatch(otp)) {
      setState(() => _error = 'Enter the 5-character code from your email.');
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setState(() => _error = 'Password must be between 8 and 128 characters.');
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.onResetPassword(_email!, otp, password);
      if (!mounted) return;
      _otpController.clear();
      _passwordController.clear();
      setState(() => _complete = true);
    } on OpointAuthException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Password reset failed. Request a new code.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(
        _complete ? 'Password updated' : 'Set or reset your Otya password',
      ),
      content: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_complete) ...[
                const Text(
                  'Your existing Otya account now has a password. Sign in '
                  'with your 3id and the new password. No second account was created.',
                ),
              ] else if (!_codeSent) ...[
                const Text(
                  'Already use Google in Omy? Enter the same verified email '
                  'on that Otya account. This sets a password for the existing '
                  'account; it does not create another account.',
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _emailController,
                  keyboardType: TextInputType.emailAddress,
                  autofillHints: const [AutofillHints.email],
                  autocorrect: false,
                  decoration: const InputDecoration(
                    labelText: 'Verified Otya email',
                  ),
                  enabled: !_busy,
                ),
              ] else ...[
                Text(
                  'If the email can receive password-reset mail, a code has '
                  'been sent to $_email. The code expires in 10 minutes.',
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _otpController,
                  textCapitalization: TextCapitalization.characters,
                  maxLength: 5,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  decoration: const InputDecoration(
                    labelText: 'Reset code',
                    hintText: 'A1234',
                    counterText: '',
                  ),
                  enabled: !_busy,
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _passwordController,
                  obscureText: _obscurePassword,
                  autofillHints: const [AutofillHints.newPassword],
                  decoration: InputDecoration(
                    labelText: 'New password (8–128 characters)',
                    suffixIcon: IconButton(
                      tooltip: _obscurePassword
                          ? 'Show password'
                          : 'Hide password',
                      onPressed: _busy
                          ? null
                          : () => setState(
                              () => _obscurePassword = !_obscurePassword,
                            ),
                      icon: Icon(
                        _obscurePassword
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                    ),
                  ),
                  enabled: !_busy,
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(
                  _error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ],
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: _busy ? null : () => Navigator.of(context).pop(),
          child: Text(_complete ? 'Close' : 'Cancel'),
        ),
        if (_codeSent && !_complete)
          TextButton(
            onPressed: _busy ? null : _sendCode,
            child: const Text('Resend code'),
          ),
        if (!_complete)
          FilledButton(
            onPressed: _busy ? null : (_codeSent ? _resetPassword : _sendCode),
            child: _busy
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(_codeSent ? 'Update password' : 'Send reset code'),
          ),
      ],
    );
  }
}
Formatted 1 file (1 changed) in 0.05 seconds.
