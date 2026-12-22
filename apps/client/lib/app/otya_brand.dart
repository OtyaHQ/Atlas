import 'package:material_ui/material_ui.dart';

/// The approved Otya company artwork is shared by the customer and staff apps.
class OtyaBrandMark extends StatelessWidget {
  const OtyaBrandMark({required this.size, super.key});

  final double size;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/brand/otya-master-icon.png',
      width: size,
      height: size,
      fit: BoxFit.contain,
      semanticLabel: 'Otya',
      cacheWidth: (size * 3).round(),
    );
  }
}
