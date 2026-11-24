import 'package:material_ui/material_ui.dart';

import '../../auth/data/oid_auth_repository.dart';
import 'workspace_shell.dart';

class WorkspaceAccessGate extends StatefulWidget {
  const WorkspaceAccessGate({
    required this.session,
    required this.onSignOut,
    super.key,
  });

  final OpointSession session;
  final VoidCallback onSignOut;

  @override
  State<WorkspaceAccessGate> createState() => _WorkspaceAccessGateState();
}

class _WorkspaceAccessGateState extends State<WorkspaceAccessGate> {
  String? _selectedCompanyId;

  @override
  Widget build(BuildContext context) {
    final memberships = widget.session.memberships;
    if (memberships.isEmpty) {
      return _NoCompanyAccess(
        session: widget.session,
        onSignOut: widget.onSignOut,
      );
    }

    final selected = memberships.firstWhere(
      (item) => item.companyId == _selectedCompanyId,
      orElse: () => memberships.first,
    );
    return WorkspaceShell(
      companyName: selected.companyName,
      role: selected.role,
      email: widget.session.email,
      memberships: memberships,
      selectedCompanyId: selected.companyId,
      onCompanyChanged: (value) {
        setState(() => _selectedCompanyId = value);
      },
      onSignOut: widget.onSignOut,
    );
  }
}

class _NoCompanyAccess extends StatelessWidget {
  const _NoCompanyAccess({
    required this.session,
    required this.onSignOut,
  });

  final OpointSession session;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final hasPending = session.pendingMemberships.isNotEmpty;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Opoint access'),
        actions: [
          TextButton.icon(
            onPressed: onSignOut,
            icon: const Icon(Icons.logout_outlined),
            label: const Text('Sign out'),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620),
            child: Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(22),
                side: BorderSide(color: colors.outlineVariant),
              ),
              child: Padding(
                padding: const EdgeInsets.all(26),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      hasPending
                          ? Icons.hourglass_top_rounded
                          : Icons.business_outlined,
                      color: colors.primary,
                      size: 32,
                    ),
                    const SizedBox(height: 18),
                    Text(
                      hasPending
                          ? 'Your company invitation is awaiting activation'
                          : 'No company access is linked to this Otya ID',
                      style: theme.textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.4,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      session.emailVerified
                          ? 'Signed in as ${session.email}. Opoint only shows company records after an Owner or Admin invites this verified email and activates the membership.'
                          : 'Signed in as ${session.email}. Verify this email in your Otya Account, then ask your company Owner or Admin to invite the same address.',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: colors.onSurfaceVariant,
                        height: 1.55,
                      ),
                    ),
                    if (hasPending) ...[
                      const SizedBox(height: 22),
                      Text(
                        'Pending memberships',
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 8),
                      for (final membership in session.pendingMemberships)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: const Icon(Icons.apartment_outlined),
                          title: Text(membership.companyName),
                          subtitle: Text(
                            '${membership.role} · Awaiting Owner/Admin activation',
                          ),
                        ),
                    ],
                    const SizedBox(height: 14),
                    Text(
                      'Your Otya ID is a personal identity. It does not '
                      'automatically grant access to a company, branch, '
                      'employee role or financial operation.',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: colors.onSurfaceVariant,
                        height: 1.5,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class BrowserSessionPendingScreen extends StatelessWidget {
  const BrowserSessionPendingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 540),
            child: Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(22),
                side: BorderSide(color: colors.outlineVariant),
              ),
              child: Padding(
                padding: const EdgeInsets.all(26),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.security_outlined,
                      size: 34,
                      color: colors.primary,
                    ),
                    const SizedBox(height: 18),
                    Text(
                      'Secure browser sign-in is being prepared',
                      style: theme.textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'The browser workspace will use an OEnd-managed, '
                      'HttpOnly session on opoint.otya.site. Browser tokens '
                      'will not be stored in local storage or exposed to '
                      'page scripts. Use the Opoint Android app while this '
                      'session boundary is completed.',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: colors.onSurfaceVariant,
                        height: 1.55,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
