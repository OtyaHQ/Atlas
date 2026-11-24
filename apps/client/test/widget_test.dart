import 'dart:ui' show Size;

import 'package:flutter_test/flutter_test.dart';
import 'package:opoint_client/app/opoint_app.dart';

void main() {
  testWidgets('shows the company workspace without fabricated business data',
      (tester) async {
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(const OpointApp());

    expect(find.text('Welcome to Opoint'), findsOneWidget);
    expect(
      find.text('Company access is not connected in this build'),
      findsOneWidget,
    );
    expect(find.textContaining('No sample balances'), findsOneWidget);
    expect(find.textContaining('UGX'), findsNothing);
  });

  testWidgets('workspace navigation opens the selected section',
      (tester) async {
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(const OpointApp());

    await tester.tap(find.text('Inventory').first);
    await tester.pumpAndSettle();

    expect(find.text('Inventory workspace'), findsOneWidget);
    expect(
      find.text('Live company data is not connected in this build'),
      findsOneWidget,
    );
  });
}
