// T404 mini read (owner 2026-12-04 «اعتمد», preview 6): the rows the app's cards page shows for the cards read this round:
// each card's number, its parts as short chips (plus green, minus red), and the line it leads to with that line's items.
import { buildLine, fitOffer, shownParts, type CompactTree, type EnemyCounts } from './augmentTree.js';

/** The fit parts' long reasons (augmentTree.fitOffer) as the page's short chip labels (owner: «الكلام الكثير مابيه مختصر»). */
const SHORT: Record<string, string> = {
  'أساس الشجرة لبطلك': 'أساس',
  'ليست في شجرة بطلك (محايد)': 'أساس',
  'يكمل خطاً بدأته': 'يكمل خطك',
  'خارج الخط الذي بدأته': 'خارج خطك',
  'مع ما اخترته': 'مع بطاقاتك',
  'سلاح القدر مع أغراض خطك': 'سلاح القدر',
  'نتائج المباريات والمواقع': 'المواقع',
  'يرتبط بتعزيز عندك': 'مرتبط ببطاقتك',
  'يتركب مع بطاقة عندك في نصوص البطاقات': 'مرتبط ببطاقتك',
  'يتعارض مع بطاقة عندك في نصوص البطاقات': 'يتعارض مع بطاقتك',
  'تشكيلة الفريقين': 'الفريقان',
  'يجمع الإحصائية نفسها مع ما عندك': 'نفس الإحصائية',
  'ضربة حرجة فوق 100% تضيع': 'كريت فوق 100',
  'المهارة المختارة على البطاقة': 'المهارة',
  'نوع ضرر لا يناسب بلدك': 'نوع ضرر لا يناسب',
  'بطلك بلا مانا': 'بلا مانا',
  'بلا ضربة حرجة تكبر معها': 'بلا كريت',
  'شرطها لا تحققه مهارات بطلك': 'شرطها لا يتحقق',
  'الرقم محصور بين 0 و100': 'سقف 100',
};
export const shortLabel = (t: string) => SHORT[t] ?? t;

export interface CardRow { id: number; total: number; chips: { label: string; n: number; base: boolean }[]; line?: string; items: string[] }

/** The rows, best first; the line is the one the tree would follow once this card is held, with its first six items (English names). */
export function cardRows(tree: CompactTree, ids: readonly number[], held: readonly number[], foes: EnemyCounts | undefined, champion: number | undefined): CardRow[] {
  if (!ids.length) return [];
  return fitOffer(tree, [...ids], [...held], foes, { champion, keys: {} })
    .map((f) => {
      const shown = shownParts(f.parts);
      const line = buildLine(tree, [...held, f.id]);
      return { id: f.id, total: shown.total, chips: shown.parts.map((p, i) => ({ label: shortLabel(p.t), n: p.n, base: i === 0 })), line: line?.name, items: (line?.items ?? []).slice(0, 6) };
    })
    .sort((a, b) => b.total - a.total);
}
