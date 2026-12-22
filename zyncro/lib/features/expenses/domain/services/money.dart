// Calculs monétaires en centimes entiers (les montants restent stockés en
// `double` d'euros dans Firestore : format inchangé).

/// Montant maximal saisissable dans l'app (dépense ou remboursement).
const maxEntryAmount = 999999.99;

/// Enveloppe de sécurité d'un montant stocké (rules Firestore : même borne).
/// Au-delà, les sommes en centimes pourraient déborder des entiers 64 bits.
const maxStoredAmount = 1e9;

/// Montant saisi acceptable : fini, strictement positif, au plus
/// [maxEntryAmount]. `double.tryParse` accepte « NaN » et « Infinity », et
/// `NaN <= 0` comme `NaN > max` sont faux : sans `isFinite`, « NaN » passait.
bool isValidEntryAmount(double? value) =>
    value != null && value.isFinite && value > 0 && value <= maxEntryAmount;

/// Montant stocké exploitable : fini et dans l'enveloppe [maxStoredAmount].
bool isUsableStoredAmount(double value) =>
    value.isFinite && value.abs() <= maxStoredAmount;

/// Euros → centimes. Une valeur non finie compte pour 0 (`round()` lèverait
/// « Infinity or NaN toInt » et ferait planter tout l'écran des soldes) ; une
/// valeur hors enveloppe est bornée à ±[maxStoredAmount].
int toCents(double euros) {
  if (!euros.isFinite) return 0;
  return (euros.clamp(-maxStoredAmount, maxStoredAmount) * 100).round();
}

double fromCents(int cents) => cents / 100;

/// Répartit [totalCents] proportionnellement à [weights] (méthode du plus
/// fort reste) : la somme du résultat vaut **exactement** [totalCents].
/// À égalité de reste, l'ordre d'itération de [weights] départage (stable).
/// Poids négatifs ou non finis ignorés ; somme des poids nulle → parts nulles.
Map<K, int> allocateCents<K>(int totalCents, Map<K, double> weights) {
  final keys = weights.keys.toList();
  final w = [
    for (final k in keys)
      weights[k]!.isFinite && weights[k]! > 0 ? weights[k]! : 0.0,
  ];
  final sumW = w.fold(0.0, (a, b) => a + b);
  if (sumW <= 0 || keys.isEmpty) return {for (final k in keys) k: 0};
  final sign = totalCents < 0 ? -1 : 1;
  final total = totalCents.abs();
  final raw = [for (final x in w) total * x / sumW];
  final cents = [for (final r in raw) r.floor()];
  var rest = total - cents.fold(0, (a, b) => a + b);
  final order = List<int>.generate(keys.length, (i) => i)
    ..sort((a, b) {
      final fa = raw[a] - cents[a];
      final fb = raw[b] - cents[b];
      final byFraction = fb.compareTo(fa);
      return byFraction != 0 ? byFraction : a.compareTo(b);
    });
  for (final i in order) {
    if (rest == 0) break;
    if (w[i] == 0) continue;
    cents[i]++;
    rest--;
  }
  return {for (var i = 0; i < keys.length; i++) keys[i]: sign * cents[i]};
}

/// Lit un montant saisi (« 12,5 » ou « 12.5 »). Renvoie `null` si la saisie
/// n'est pas un nombre **fini** : `double.tryParse` accepte « NaN »,
/// « Infinity » et « 1e400 » (→ infini), qui ne sont pas des montants.
double? parseAmountInput(String input) {
  final value = double.tryParse(input.replaceAll(',', '.').trim());
  return value != null && value.isFinite ? value : null;
}
