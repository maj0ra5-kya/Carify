import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { desktop as desktopApp } from '@/lib/desktop';
import { useDesktop } from '@/lib/layout';
import { notify } from '@/lib/confirm';
import { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Columns, Icon, IconBox, IconName, Overline, PageTitle, Screen, T, tap, Toggle } from '@/components/ui';
import { useStore } from '@/data/store';
import type { Expense, ExpenseCategory } from '@/data/types';
import { dmy, euro, longDate, num } from '@/lib/format';
import { colors, radius } from '@/theme';

type Period = 'year' | '12m' | 'quarter';
const PERIODS: { key: Period; label: string }[] = [
  { key: 'year', label: `Anno ${new Date().getFullYear()}` },
  { key: '12m', label: 'Ultimi 12 mesi' },
  { key: 'quarter', label: 'Ultimo trimestre' },
];

const CATS: { key: ExpenseCategory; title: string; icon: IconName }[] = [
  { key: 'manutenzione', title: 'Tagliandi & Manutenzione', icon: 'wrench-outline' },
  { key: 'carburante', title: 'Carburante & Rifornimenti', icon: 'gas-station-outline' },
  { key: 'assicurazione', title: 'Assicurazione', icon: 'shield-car' },
  { key: 'tasse', title: 'Tasse & Bollo', icon: 'bank-outline' },
  { key: 'altro', title: 'Altre spese', icon: 'dots-horizontal' },
];

function range(p: Period): [Date, Date] {
  const now = new Date();
  if (p === 'year') return [new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear(), 11, 31, 23, 59)];
  const from = new Date(now);
  from.setMonth(now.getMonth() - (p === '12m' ? 12 : 3));
  return [from, now];
}

export default function ReportScreen() {
  const store = useStore();
  const [vehicleId, setVehicleId] = useState<string | 'all'>(store.primaryVehicle?.id ?? 'all');
  const [period, setPeriod] = useState<Period>('year');
  const [cats, setCats] = useState<Record<ExpenseCategory, boolean>>({ manutenzione: true, carburante: true, assicurazione: true, tasse: true, altro: true });
  const [fiscal, setFiscal] = useState(true);
  const [busy, setBusy] = useState(false);

  const [from, to] = range(period);
  const inRange = useMemo(
    () =>
      store.expenses.filter((e) => {
        const t = new Date(e.date).getTime();
        return (vehicleId === 'all' || e.vehicleId === vehicleId) && t >= from.getTime() && t <= to.getTime();
      }),
    [store.expenses, vehicleId, from, to],
  );
  const included = inRange.filter((e) => cats[e.category]);
  const total = included.reduce((s, e) => s + e.amount, 0);
  const byCat = (c: ExpenseCategory) => inRange.filter((e) => e.category === c);
  const allOn = Object.values(cats).every(Boolean);

  const desktop = useDesktop();
  const generate = async (share: boolean) => {
    setBusy(true);
    try {
      const html = buildHtml({
        title: vehicleId === 'all' ? 'Tutti i veicoli' : (() => { const v = store.vehicle(vehicleId); return v ? [`${v.brand} ${v.model}`, v.plate].filter(Boolean).join(' · ') : 'Veicolo'; })(),
        from,
        to,
        expenses: included,
        total,
        owner: fiscal && store.profile.name ? store.profile.name : undefined,
      });
      if (desktopApp) {
        if (!share) {
          const name = `Carify-report-spese-${new Date().toISOString().slice(0, 10)}.pdf`;
          const saved = await desktopApp.savePdf(html, name);
          if (saved) notify('PDF salvato', saved);
        } else {
          await desktopApp.printHtml(html);
        }
        return;
      }
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
        return;
      }
      const { uri } = await Print.printToFileAsync({ html });
      if (share && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Condividi report spese' });
      } else {
        await Print.printAsync({ uri });
      }
    } catch {
      notify('Errore', 'Non è stato possibile generare il PDF.');
    } finally {
      setBusy(false);
    }
  };

  const blk_preview = (
    <>
      <View>
        <Overline right={`${included.length} voci`} rightColor={colors.primaryLight}>
          ANTEPRIMA DOCUMENTO (PDF)
        </Overline>
        <Card style={{ gap: 14, backgroundColor: '#1F1517', borderColor: '#3A2228' }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <IconBox name="file-document-outline" tone="primary" size={48} />
            <View style={{ flex: 1 }}>
              <T v="title">CARIFY EXPENSE DOSSIER</T>
              <T v="technical" c={colors.tertiary} style={{ marginTop: 4 }}>
                SPESE, TAGLIANDI & SCADENZE
              </T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="technical" c={colors.ink2}>
                TOTALE
              </T>
              <T v="metricMd" c={colors.primaryLight}>
                {euro(total, 0)}
              </T>
            </View>
          </View>
          <View style={{ backgroundColor: colors.bg, borderRadius: radius.lg, padding: 12, gap: 10 }}>
            <T v="technical" c={colors.ink}>
              {longDate(from.toISOString())} — {longDate(to.toISOString())}
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Mini label="VOCI" value={String(included.length)} />
              <Mini label="INTERVENTI" value={String(included.filter((e) => e.category === 'manutenzione').length)} />
              <Mini label="NEL LIBRETTO" value={String(included.filter((e) => e.inLogbook).length)} color={colors.tertiary} />
            </View>
          </View>
        </Card>
      </View>

    </>
  );
  const blk_vehicle = (
    <>
      <View>
        <Overline right={`${store.vehicles.length} disponibili`}>SELEZIONA VEICOLO</Overline>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip label={`Tutti i veicoli (${store.vehicles.length})`} icon="garage" active={vehicleId === 'all'} onPress={() => setVehicleId('all')} />
          {store.vehicles.map((v) => (
            <Chip key={v.id} label={`${v.brand} ${v.model}`} icon="car-side" active={vehicleId === v.id} onPress={() => setVehicleId(v.id)} />
          ))}
        </ScrollView>
      </View>

    </>
  );
  const blk_period = (
    <>
      <View>
        <Overline>INTERVALLO TEMPORALE</Overline>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PERIODS.map((p) => (
            <Chip key={p.key} label={p.label} active={period === p.key} onPress={() => setPeriod(p.key)} />
          ))}
        </View>
      </View>

    </>
  );
  const blk_cats = (
    <>
      <View>
        <Overline
          right={allOn ? 'DESELEZIONA TUTTO' : 'SELEZIONA TUTTO'}
          rightColor={colors.primaryLight}
          onRightPress={() => setCats(Object.fromEntries(CATS.map((c) => [c.key, !allOn])) as Record<ExpenseCategory, boolean>)}
        >
          VOCI DA INCLUDERE
        </Overline>
        <View style={{ gap: 8 }}>
          {CATS.map((c) => {
            const items = byCat(c.key);
            const sum = items.reduce((s, e) => s + e.amount, 0);
            const on = cats[c.key];
            return (
              <Card
                key={c.key}
                onPress={() => setCats((s) => ({ ...s, [c.key]: !s[c.key] }))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: on ? 1 : 0.55 }}
              >
                <IconBox name={c.icon} />
                <View style={{ flex: 1 }}>
                  <T v="labelLg">{c.title}</T>
                  <T v="bodySm" c={colors.ink2}>
                    {items.length} {items.length === 1 ? 'voce registrata' : 'voci registrate'}
                  </T>
                </View>
                <T v="labelLg">{euro(sum)}</T>
                <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={on ? colors.primary : colors.ink2} />
              </Card>
            );
          })}
        </View>
      </View>

    </>
  );
  const blk_options = (
    <>
      <View>
        <Overline>OPZIONI FORMATO E FISCALE</Overline>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="labelLg">Intestazione per detrazione fiscale</T>
            <T v="bodySm" c={colors.ink2}>
              {"Aggiunge il nome dell'intestatario sul documento"}
            </T>
          </View>
          <Toggle value={fiscal} onChange={setFiscal} />
        </Card>
      </View>

    </>
  );
  const blk_buttons = (
    <>
      <Button label={busy ? 'Generazione…' : desktopApp ? 'Salva PDF sul computer' : 'Genera ed esporta PDF'} icon="download" size="lg" disabled={busy || included.length === 0} onPress={() => generate(false)} />
      <Button
        label={desktopApp ? 'Stampa' : 'Invia al commercialista / Condividi'}
        icon={desktopApp ? 'printer-outline' : 'email-fast-outline'}
        variant="secondary"
        disabled={busy || included.length === 0}
        onPress={() => {
          tap();
          generate(true);
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <Icon name="shield-check-outline" size={14} />
        <T v="bodySm" c={colors.ink2}>
          Il PDF viene generato sul dispositivo.
        </T>
      </View>
    </>
  );

  return (
    <Screen section="REPORT">
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, display: desktop ? 'none' : 'flex' }}>
          <Icon name="file-pdf-box" size={16} color={colors.primary} />
          <T v="technical" c={colors.primaryLight}>
            CARIFY TELEMETRY DOCS
          </T>
        </View>
        <PageTitle title={desktop ? 'Report spese' : 'Esporta Report Spese'} subtitle={desktop ? 'Crea un PDF delle spese da salvare, stampare o inviare al commercialista' : undefined} back />
      </View>

      {desktop ? (
        <Columns
          ratio={[3, 2]}
          left={
            <>
              {blk_vehicle}
              {blk_period}
              {blk_cats}
              {blk_options}
            </>
          }
          right={
            <>
              {blk_preview}
              {blk_buttons}
            </>
          }
        />
      ) : (
        <>
          {blk_preview}
          {blk_vehicle}
          {blk_period}
          {blk_cats}
          {blk_options}
          {blk_buttons}
        </>
      )}
    </Screen>
  );
}

function Mini({ label, value, color = colors.ink }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.mini}>
      <T v="technical" c={colors.ink2}>
        {label}
      </T>
      <T v="title" c={color}>
        {value}
      </T>
    </View>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function buildHtml({ title, from, to, expenses, total, owner }: { title: string; from: Date; to: Date; expenses: Expense[]; total: number; owner?: string }) {
  const rows = [...expenses]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(
      (e) => `<tr><td>${dmy(e.date)}</td><td>${esc(e.title)}<div class="sub">${esc(e.provider)}</div></td><td>${esc(CATS.find((c) => c.key === e.category)?.title ?? e.category)}</td><td class="r">${euro(e.amount)}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#151313;padding:32px}
  .brand{color:#FF4571;font-weight:800;letter-spacing:2px;font-size:12px}
  h1{margin:4px 0 2px;font-size:26px}
  .meta{color:#666;font-size:12px;margin-bottom:24px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th{text-align:left;border-bottom:2px solid #151313;padding:8px 6px;font-size:10px;letter-spacing:1px;text-transform:uppercase}
  td{border-bottom:1px solid #ddd;padding:8px 6px;vertical-align:top}
  .sub{color:#888;font-size:10px;margin-top:2px}
  .r{text-align:right;white-space:nowrap}
  .tot{margin-top:16px;text-align:right;font-size:18px;font-weight:800}
  .tot span{color:#FF4571}
  .foot{margin-top:32px;color:#999;font-size:10px}
  </style></head><body>
  <div class="brand">CARIFY · EXPENSE DOSSIER</div>
  <h1>${esc(title)}</h1>
  <div class="meta">Periodo: ${dmy(from.toISOString())} — ${dmy(to.toISOString())}${owner ? ` · Intestatario: ${esc(owner)}` : ''} · ${num(expenses.length)} voci</div>
  <table><thead><tr><th>Data</th><th>Voce</th><th>Categoria</th><th class="r">Importo</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="tot">Totale: <span>${euro(total)}</span></div>
  <div class="foot">Generato con Carify il ${dmy(new Date().toISOString())}.</div>
  </body></html>`;
}

const styles = StyleSheet.create({
  mini: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10, gap: 4 },
});
