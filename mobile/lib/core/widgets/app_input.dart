import 'package:flutter/material.dart';

import '../palette.dart';

OutlineInputBorder _border(Color color, [double width = 1]) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: BorderSide(color: color, width: width),
    );

/// Shared look for every text field in the app.
InputDecoration appInputDecoration({
  required String label,
  IconData? icon,
  Widget? suffix,
  String? helper,
  String? prefixText,
}) {
  return InputDecoration(
    labelText: label,
    helperText: helper,
    prefixText: prefixText,
    prefixIcon: icon == null ? null : Icon(icon),
    suffixIcon: suffix,
    filled: true,
    fillColor: AppColors.card,
    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    border: _border(AppColors.line),
    enabledBorder: _border(AppColors.line),
    disabledBorder: _border(AppColors.line),
    focusedBorder: _border(AppColors.brand, 2),
    errorBorder: _border(AppColors.danger),
    focusedErrorBorder: _border(AppColors.danger, 2),
  );
}