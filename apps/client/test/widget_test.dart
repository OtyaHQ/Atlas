import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:opoint_client/app/opoint_app.dart';
import 'package:opoint_client/features/auth/data/oid_auth_repository.dart';
import 'package:opoint_client/features/workspace/presentation/workspace_shell.dart';

class FakeAuthRepository implements OpointSessionRepository {
  FakeAuthRepository(
    this.session, {
    this.phoneEnabled = false,
    this.phoneRequestStatus = 'accepted',
  });

  final OpointSession? session;
  final bool phoneEnabled;
  final String phoneRequestStatus;

  @override
  Future<OpointSession?> restoreSession() async => session;

  @override
  Future<OpointSession> signIn({
    required String identifier,
    required String password,
    String? totpCode,
    String? recoveryCode,
  }) async {
    if (session == null) throw StateError('No fake session was configured');
    return session!;
  }

  @override
  Future<OpointSession> acceptInvitation(String token) async => session!;

  @override
  Future<void> requestPasswordReset({required String email}) async {}

  @override
  Future<void> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  }) async {}

  @override
  Future<bool> phoneVerificationEnabled() async => phoneEnabled;

  @override
  Future<String> requestPhoneVerification({
    required String companyId,
    required String phoneNumber,
  }) async => phoneRequestStatus;

  @override
  Future<void> verifyPhoneVerification({
    required String companyId,
    required String otp,
  }) async {}

  @override
  Future<void> signOut() async {}
}

OpointSession session({
  List<OpointMembership> memberships = const [],
  List<OpointPendingMembership> pending = const [],
  bool emailVerified = true,
}) {
  return OpointSession(
    accessToken: 'test-access',
    refreshToken: 'test-refresh',
    userId: 'identity-1',
    email: 'staff@example.com',
    emailVerified: emailVerified,
    memberships: memberships,
    pendingMemberships: pending,
  );
}

void setWideViewport(WidgetTester tester) {
  tester.view.physicalSize = const Size(1440, 900);
  tester.view.devicePixelRatio = 1;
}

void main() {
  testWidgets('phone workspace keeps company selector in the drawer', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final memberships = [
      OpointMembership(
        membershipId: 'membership-1',
        companyId: 'company-1',
        companyName: 'A very long company name for a compact mobile phone',
        companySlug: 'company-one',
        displayName: 'Owner',
        role: 'OWNER',
        branchName: 'Main branch',
      ),
      OpointMembership(
        membershipId: 'membership-2',
        companyId: 'company-2',
        companyName: 'Second company',
        companySlug: 'company-two',
        displayName: 'Owner',
        role: 'OWNER',
        branchName: 'Main branch',
      ),
    ];
    String? changedCompany;

    await tester.pumpWidget(
      MaterialApp(
        home: WorkspaceShell(
          companyName: memberships.first.companyName,
          role: 'OWNER',
          email: 'staff@example.com',
          authRepository: FakeAuthRepository(session(memberships: memberships)),
          memberships: memberships,
          selectedCompanyId: memberships.first.companyId,
          onCompanyChanged: (value) => changedCompany = value,
          onSignOut: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byType(DropdownButton<String>), findsNothing);
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byType(DropdownButton<String>), findsOneWidget);
    await tester.tap(find.byType(DropdownButton<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Second company').last);
    await tester.pumpAndSettle();
    expect(changedCompany, 'company-2');
  });

  testWidgets('Opoint sign-in requests a public Otya ID', (tester) async {
    setWideViewport(tester);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      OpointApp(authRepository: FakeAuthRepository(null)),
    );
    await tester.pumpAndSettle();

    final identifierField = find.byType(TextFormField).first;
    final decorator = tester.widget<InputDecorator>(
      find.descendant(
        of: identifierField,
        matching: find.byType(InputDecorator),
      ),
    );
    final editable = tester.widget<EditableText>(
      find.descendant(of: identifierField, matching: find.byType(EditableText)),
    );
    expect(decorator.decoration.labelText, 'Otya User ID');
    expect(decorator.decoration.hintText, '3id35189');
    expect(editable.keyboardType, TextInputType.text);
  });

  testWidgets(
    'Opoint sign-in offers password setup for an existing Otya account',
    (tester) async {
      setWideViewport(tester);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        OpointApp(authRepository: FakeAuthRepository(null)),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Forgot or set a password?'));
      await tester.pumpAndSettle();

      expect(find.text('Set or reset your Otya password'), findsOneWidget);
      expect(find.textContaining('Already use Google in Omy?'), findsOneWidget);
      expect(
        find.textContaining('does not create another account'),
        findsOneWidget,
      );
    },
  );

  testWidgets('user without a company membership cannot see workspace data', (
    tester,
  ) async {
    setWideViewport(tester);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      OpointApp(authRepository: FakeAuthRepository(session())),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('No company access is linked to this Otya ID'),
      findsOneWidget,
    );
    expect(find.text('Welcome to Opoint'), findsNothing);
    expect(find.text('Inventory'), findsNothing);
  });

  testWidgets(
    'Opoint phone verification stays hidden until the server enables it',
    (tester) async {
      setWideViewport(tester);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final activeMembership = OpointMembership(
        membershipId: 'membership-1',
        companyId: 'company-1',
        companyName: 'Otya Holdings',
        companySlug: 'otya-holdings',
        displayName: 'Owner',
        role: 'OWNER',
        branchName: 'Main branch',
      );

      await tester.pumpWidget(
        OpointApp(
          authRepository: FakeAuthRepository(
            session(memberships: [activeMembership]),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Settings').first);
      await tester.pumpAndSettle();

      expect(find.text('Phone verification'), findsNothing);
    },
  );

  testWidgets(
    'Opoint phone verification appears only in enabled Opoint settings',
    (tester) async {
      setWideViewport(tester);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final activeMembership = OpointMembership(
        membershipId: 'membership-1',
        companyId: 'company-1',
        companyName: 'Otya Holdings',
        companySlug: 'otya-holdings',
        displayName: 'Owner',
        role: 'OWNER',
        branchName: 'Main branch',
      );

      await tester.pumpWidget(
        OpointApp(
          authRepository: FakeAuthRepository(
            session(memberships: [activeMembership]),
            phoneEnabled: true,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Settings').first);
      await tester.pumpAndSettle();

      expect(find.text('Phone verification'), findsOneWidget);
      expect(
        find.textContaining('does not enable phone sign-in'),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'Opoint explains when phone-message delivery cannot be confirmed',
    (tester) async {
      setWideViewport(tester);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final activeMembership = OpointMembership(
        membershipId: 'membership-1',
        companyId: 'company-1',
        companyName: 'Otya Holdings',
        companySlug: 'otya-holdings',
        displayName: 'Owner',
        role: 'OWNER',
        branchName: 'Main branch',
      );

      await tester.pumpWidget(
        OpointApp(
          authRepository: FakeAuthRepository(
            session(memberships: [activeMembership]),
            phoneEnabled: true,
            phoneRequestStatus: 'unknown',
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Settings').first);
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byWidgetPredicate(
          (widget) =>
              widget is TextField &&
              widget.decoration?.hintText == '+256700123456',
        ),
        '+256700123456',
      );
      await tester.tap(find.text('Send verification code'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'We could not confirm whether a verification message was sent. Check your phone before requesting another code.',
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          'Your verification message was accepted for delivery. Enter the code when it arrives.',
        ),
        findsNothing,
      );
      expect(
        find.textContaining('Codes expire after 10 minutes'),
        findsOneWidget,
      );
      expect(find.text('Change number or try again'), findsOneWidget);
    },
  );

  testWidgets('active company membership opens the company workspace', (
    tester,
  ) async {
    setWideViewport(tester);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final activeMembership = OpointMembership(
      membershipId: 'membership-1',
      companyId: 'company-1',
      companyName: 'Otya Holdings',
      companySlug: 'otya-holdings',
      displayName: 'Owner',
      role: 'OWNER',
      branchName: 'Main branch',
    );

    await tester.pumpWidget(
      OpointApp(
        authRepository: FakeAuthRepository(
          session(memberships: [activeMembership]),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Welcome to Opoint'), findsOneWidget);
    expect(
      find.text('Otya Holdings · OWNER · staff@example.com'),
      findsOneWidget,
    );
    expect(find.text('Company access verified'), findsOneWidget);
    expect(find.textContaining('No sample balances'), findsOneWidget);
    expect(find.textContaining('UGX'), findsNothing);

    await tester.tap(find.text('Inventory').first);
    await tester.pumpAndSettle();

    expect(find.text('Inventory workspace'), findsOneWidget);
    expect(
      find.text('Live business data is not connected yet'),
      findsOneWidget,
    );
  });
}
