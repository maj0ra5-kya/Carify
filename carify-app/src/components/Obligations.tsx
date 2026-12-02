import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Row } from '@/components/desktop/widgets';
import { Badge, Button, Card, Icon, IconBox, T } from '@/components/ui';
import { useDesktop } from '@/lib/layout';
import type { Vehicle } from '@/data/types';
import { dmy, num } from '@/lib/format';
import { Obligation, obligationSummary, serviceMeta } from '@/lib/obligations';
import { colors, radius, Tone } from '@/theme';

export const bookAppointment = (o: Obligation) =>
  router.push({ pathname: '/nuovo', params: { tab: 'scadenza', vehicleId: o.vehicleId, kind: o.kind } });

export const registerDone = (o: Obligation) =>
  router.push({ pathname: '/nuovo', params: { tab: 'spesa', vehicleId: o.vehicleId, service: o.kind } });

function dueText(o: Obligation) {
  const parts: string[] = [];
  if (o.dueDate) parts.push(`${o.daysLeft !== undefined && o.daysLeft < 0 ? 'Scaduta il' : 'Scade il'} ${dmy(o.dueDate)}`);
  if (o.dueKm !== undefined) parts.push(`o a ${num(o.dueKm)} km`);
  return parts.join(' ');
}

/** Avviso grande: scadenza vicina e nessun appuntamento → invita a prenotare / pagare */
export function ObligationAlert({ o, vehicle }: { o: Obligation; vehicle?: Vehicle }) {
  const meta = serviceMeta[o.kind];
  const overdue = o.status === 'overdue';
  const isAppointment = meta.action === 'appointment';
  const desktop = useDesktop();
  const grow = desktop ? undefined : { flex: 1, height: 42 };
  const tall = desktop ? undefined : { height: 42 };
  return (
    <Card style={[styles.alert, overdue && { borderColor: '#5a2229' }]}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <IconBox name={meta.icon} tone={overdue ? 'primary' : 'secondary'} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Badge label={overdue ? 'SCADUTA' : isAppointment ? 'DA PRENOTARE' : 'DA PAGARE'} tone={overdue ? 'primary' : 'secondary'} dot />
            {vehicle && (
              <T v="technical" c={colors.ink2}>
                {vehicle.brand} {vehicle.model}
              </T>
            )}
          </View>
          <T v="title" style={{ marginTop: 4 }}>
            {o.firstRevision ? 'Prima revisione' : meta.label}
          </T>
          <T v="bodySm" c={colors.ink2}>
            {dueText(o)}
          </T>
          <T v="labelLg" c={overdue ? colors.primaryLight : colors.secondaryLight}>
            {obligationSummary(o)}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: desktop ? 'flex-end' : undefined }}>
        {isAppointment ? (
          <>
            <Button label="Già fatta" icon="check" variant="secondary" size="sm" style={tall} onPress={() => registerDone(o)} />
            <Button label="Fissa appuntamento" icon="calendar-plus" size="sm" style={grow} onPress={() => bookAppointment(o)} />
          </>
        ) : (
          <>
            <Button label="Promemoria" icon="calendar-plus" variant="secondary" size="sm" style={tall} onPress={() => bookAppointment(o)} />
            <Button label="Segna come pagato" icon="check" size="sm" style={grow} onPress={() => registerDone(o)} />
          </>
        )}
      </View>
    </Card>
  );
}

/** Testo, colore e azione della riga di stato di una scadenza periodica */
function obligationView(o: Obligation) {
  const meta = serviceMeta[o.kind];
  let badge = 'IN REGOLA';
  let tone: Tone = 'tertiary';
  let sub = '';
  if (o.appointment) {
    badge = `APPUNT. ${dmy(o.appointment.date).slice(0, 5)}`;
    tone = 'tertiary';
    sub = `Appuntamento fissato · ${dueText(o) || 'scadenza non calcolata'}`;
  } else if (o.status === 'unknown') {
    badge = 'DA IMPOSTARE';
    tone = 'neutral';
    sub = o.kind === 'ministeriale' ? "Indica l'ultima revisione o la data di immatricolazione" : `Indica ${meta.lastLabel.toLowerCase()}`;
  } else {
    sub = `${dueText(o)} · ${obligationSummary(o)}`;
    if (o.status === 'overdue') {
      badge = 'SCADUTA';
      tone = 'primary';
    } else if (o.status === 'due') {
      badge = meta.action === 'appointment' ? 'DA PRENOTARE' : 'DA PAGARE';
      tone = 'secondary';
    }
  }

  const onPress = () => {
    if (o.appointment) router.push(`/intervento/${o.appointment.id}`);
    else if (o.status === 'unknown') router.push({ pathname: '/veicolo-form', params: { id: o.vehicleId } });
    else if (meta.action === 'payment') registerDone(o);
    else bookAppointment(o);
  };
  return { meta, badge, tone, sub, onPress };
}

/** Riga di stato: una per ogni scadenza periodica del veicolo */
export function ObligationRow({ o }: { o: Obligation }) {
  const { meta, badge, tone, sub, onPress } = obligationView(o);
  return (
    <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
      <View style={styles.icon}>
        <Icon name={meta.icon} size={20} color={tone === 'primary' ? colors.primary : tone === 'secondary' ? colors.secondaryLight : colors.primaryLight} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="labelLg">{o.firstRevision ? 'Prima revisione' : meta.label}</T>
        <T v="bodySm" c={colors.ink2} numberOfLines={2}>
          {sub}
        </T>
      </View>
      <Badge label={badge} tone={tone} />
    </Card>
  );
}

/** Versione compatta per gli elenchi dell'app per PC (dentro un pannello). */
export function ObligationLine({ o, first, vehicle }: { o: Obligation; first?: boolean; vehicle?: Vehicle }) {
  const { meta, badge, tone, sub, onPress } = obligationView(o);
  return (
    <Row first={first} onPress={onPress}>
      <View style={[styles.icon, { width: 34, height: 34 }]}>
        <Icon name={meta.icon} size={17} color={tone === 'primary' ? colors.primary : tone === 'secondary' ? colors.secondaryLight : colors.primaryLight} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T v="labelLg" numberOfLines={1}>
          {o.firstRevision ? 'Prima revisione' : meta.label}
          {vehicle ? <T v="bodySm" c={colors.ink3}>{`  ·  ${vehicle.brand} ${vehicle.model}`}</T> : null}
        </T>
        <T v="bodySm" c={colors.ink2} numberOfLines={1}>
          {sub}
        </T>
      </View>
      <Badge label={badge} tone={tone} />
    </Row>
  );
}

const styles = StyleSheet.create({
  alert: { gap: 12, backgroundColor: '#1d1612', borderColor: '#3d2a1c' },
  icon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
});
