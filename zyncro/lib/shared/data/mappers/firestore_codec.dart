import 'package:cloud_firestore/cloud_firestore.dart';

/// Conversions communes Firestore ↔ Dart utilisées par les mappers.
abstract final class FirestoreCodec {
  static Timestamp fromDate(DateTime date) => Timestamp.fromDate(date);

  static DateTime toDate(Object? value) => (value! as Timestamp).toDate();

  static DateTime? toDateOrNull(Object? value) =>
      value == null ? null : (value as Timestamp).toDate();

  static List<String> stringList(Object? value) =>
      List<String>.from((value as List<dynamic>?) ?? const <dynamic>[]);

  // ── Lecture tolérante ────────────────────────────────────────────────────
  // Pour les documents partagés que tout membre peut modifier (groupe,
  // membres, réglages d'onglets) : une valeur au mauvais type, écrite hors de
  // l'app, ne doit ni faire disparaître l'espace ou le membre de la liste ni
  // casser les réglages de tout le monde. Elle est remplacée par le défaut.

  /// [value] si c'est une chaîne, sinon `null`.
  static String? stringOrNull(Object? value) => value is String ? value : null;

  /// [value] si c'est un booléen, sinon `null`.
  static bool? boolOrNull(Object? value) => value is bool ? value : null;

  /// Date d'un `Timestamp`, sinon `null` (y compris pour un mauvais type).
  static DateTime? dateOrNull(Object? value) =>
      value is Timestamp ? value.toDate() : null;

  /// Éléments chaînes de [value] si c'est une liste ; les autres sont ignorés.
  static List<String> lenientStringList(Object? value) =>
      value is List ? value.whereType<String>().toList() : const <String>[];

  /// [value] en `Map<String, dynamic>` si c'est une map, sinon `null`.
  static Map<String, dynamic>? mapOrNull(Object? value) =>
      value is Map ? Map<String, dynamic>.from(value) : null;
}
