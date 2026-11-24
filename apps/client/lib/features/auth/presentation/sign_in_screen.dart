import 'package:material_ui/material_ui.dart';

import '../data/oid_auth_repository.dart';

typedef OpointSignInCallback = Future<OpointSession> Function(
  String identifier,
  String password, {
  String? totpCode,
  String? recoveryCode,
});

class SignInScreen extends StatefulWidget {
  const SignInScreen({
    required this.onSignIn,
    this.initialError,
    super.key,
  });

  final OpointSignInCallback onSignIn;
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
                            if (!RegExp(r'^(?:3id[0-9]{5}|2IS[0-9]{8})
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
                              prefixIcon: const Icon(Icons.verified_user_outlined),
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
, caseSensitive: false).hasMatch(identifier)) {
                              return 'Enter your Otya ID: 2IS followed by eight digits';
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
                              prefixIcon: const Icon(Icons.verified_user_outlined),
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
