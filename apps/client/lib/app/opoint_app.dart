import 'package:material_ui/material_ui.dart';

import '../features/workspace/presentation/workspace_shell.dart';
import 'opoint_theme.dart';

class OpointApp extends StatelessWidget {
  const OpointApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Opoint Workspace',
      debugShowCheckedModeBanner: false,
      theme: OpointTheme.light(),
      darkTheme: OpointTheme.dark(),
      themeMode: ThemeMode.system,
      home: const WorkspaceShell(),
    );
  }
}
