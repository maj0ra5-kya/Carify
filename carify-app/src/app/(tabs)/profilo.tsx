import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useCalendarSync } from '@/components/CalendarSync';
import { ChipSelect } from '@/components/form';
import { Avatar, Button, Card, Divider, Icon, IconBox, IconButton, IconName, isHovered, Overline, PageTitle, pointer, Screen, T, Toggle } from '@/components/ui';
import { useAuth } from '@/data/auth';
import { useStore } from '@/data/store';
import type { SyncInfo } from '@/data/sync';
import { exportBackupWeb, importBackupWeb, webBackupAvailable } from '@/lib/backup';
import { feedHttpsUrl } from '@/lib/calendar';
import { cloudErrorMessage } from '@/lib/cloud';
import { confirm, notify } from '@/lib/confirm';
import { NOTIFY_OPTIONS } from '@/lib/deadlines';
import { desktop as desktopApp } from '@/lib/desktop';
import { dmy, hhmm, sameDay } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { notificationsSupported, requestNotificationPermission, sendTestNotification } from '@/lib/notifications';
import { needsInstall, pushCapable } from '@/lib/push';
import { colors, radius, Tone } from '@/theme';

export default function ProfiloScreen() {
  const store = useStore();
  const desktop = useDesktop();
  const { profile, vehicles, settings, expenses, deadlines } = store;

  const toggleNotifications = async (on: boolean) => {
    if (on && notificationsSupported) {
      const ok = await requestNotificationPermission();
      if (!ok) {
        notify(
          'Notifiche disattivate',
          Platform.OS === 'web' && desktopApp
            ? 'Per ricevere i promemoria consenti le notifiche a Carify in Impostazioni di Windows › Sistema › Notifiche.'
            : Platform.OS === 'web'
            ? 'Per ricevere i promemoria consenti le notifiche a Carify: su iPhone in Impostazioni › Notifiche › Carify, nel browser dalle impostazioni del sito.'
            : 'Per ricevere i promemoria consenti le notifiche a Carify (o a Expo Go) in Impostazioni › Notifiche di iOS.',
        );
        return;
      }
    }
    store.setSettings({ notifications: on });
  };

  // su iPhone/iPad (anche nell'app installata) "telefono", sul PC "computer"
  const deviceWord = Platform.OS !== 'web' || /iPhone|iPad|iPod|Android/.test(typeof navigator !== 'undefined' ? navigator.userAgent : '') ? 'telefono' : 'computer';
  const [testing, setTesting] = useState(false);
  const testNotification = async () => {
    setTesting(true);
    const r = await sendTestNotification(deadlines, vehicles, expenses);
    setTesting(false);
    const messages = {
      ok: ['Notifica inviata', 'Dovrebbe arrivare entro qualche secondo. Se non la vedi, controlla in Impostazioni › Notifiche › Carify che gli avvisi siano attivi.'],
      permission: ['Notifiche non consentite', 'Consenti le notifiche a Carify in Impostazioni › Notifiche › Carify, poi riprova.'],
      'not-registered': ['Dispositivo non registrato', 'Disattiva e riattiva "Notifiche scadenze", poi riprova.'],
      'too-soon': ['Un attimo', 'Hai appena inviato una prova: riprova tra mezzo minuto.'],
      error: ['Invio non riuscito', 'Il server delle notifiche non risponde. Controlla la connessione e riprova.'],
    } as const;
    notify(messages[r][0], messages[r][1]);
  };

  const resetData = () =>
    confirm(
      'Eliminare tutti i dati?',
      `Verranno cancellati il profilo, ${vehicles.length} veicoli, ${expenses.length} spese e ${deadlines.length} scadenze da questo ${Platform.OS === 'web' ? 'computer' : 'telefono'}${store.account ? ', dal tuo account e dagli altri dispositivi collegati' : ''}. L'operazione non si può annullare.`,
      'Elimina tutto',
      () => store.resetAll(),
      true,
    );

  return (
    <Screen narrow section="PROFILO">
      {desktop ? (
        <PageTitle title="Profilo e impostazioni" subtitle="Dati personali, promemoria e gestione dei dati" />
      ) : (
        <View>
          <T v="technical" c={colors.primary}>
            IL TUO ACCOUNT
          </T>
          <T v="headlineLg" style={{ marginTop: 4 }}>
            Profilo e Impostazioni
          </T>
        </View>
      )}

      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Avatar size={72} />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="headlineSm">{profile.name || 'Senza nome'}</T>
            <T v="bodySm" c={colors.ink2}>
              Su Carify dal {profile.memberSince}
            </T>
            {!!profile.email && <Row icon="email-outline" text={profile.email} />}
            {!!profile.phone && <Row icon="phone-outline" text={profile.phone} />}
          </View>
        </View>
        <View style={styles.pill}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.tertiary }} />
          <T v="labelLg">
            {plural(vehicles.length, 'veicolo', 'veicoli')} · {plural(expenses.length, 'spesa', 'spese')} · {plural(deadlines.filter((d) => !d.done).length, 'scadenza aperta', 'scadenze aperte')}
          </T>
        </View>
        <Button label="Modifica dati personali" icon="account-edit-outline" variant="secondary" onPress={() => router.push('/profilo-modifica')} />
      </Card>

      {store.cloudEnabled && <AccountSection />}

      <View>
        <Overline right={settings.notifications ? 'ATTIVE' : 'DISATTIVE'} rightColor={settings.notifications ? colors.tertiary : colors.ink2}>
          PROMEMORIA
        </Overline>
        <Card style={{ paddingVertical: 4 }}>
          <View style={styles.row}>
            <IconBox name="bell-ring-outline" />
            <View style={{ flex: 1 }}>
              <T v="labelLg">Notifiche scadenze</T>
              <T v="bodySm" c={colors.ink2}>
                Avviso prima della scadenza, il giorno prima e il giorno stesso (alle 9:00)
              </T>
            </View>
            <Toggle value={settings.notifications} onChange={toggleNotifications} />
          </View>
          <Divider />
          <View style={{ paddingVertical: 12, gap: 10 }}>
            <T v="labelLg">Anticipo predefinito per le nuove scadenze</T>
            <ChipSelect options={NOTIFY_OPTIONS.map((o) => ({ ...o }))} value={String(settings.defaultNotifyDays)} onChange={(k) => store.setSettings({ defaultNotifyDays: Number(k) })} />
          </View>
        </Card>
        {pushCapable && !desktopApp && settings.notifications && (
          <Button label={testing ? 'Invio…' : 'Invia una notifica di prova'} icon="bell-check-outline" variant="ghost" size="sm" onPress={testNotification} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
        )}
        {Platform.OS === 'web' && (
          <T v="bodySm" c={colors.ink3} style={{ marginTop: 6 }}>
            {desktopApp
              ? 'Sul PC i promemoria arrivano come notifiche di Windows mentre Carify è aperta; quelli persi vengono mostrati alla riapertura.'
              : pushCapable
              ? 'I promemoria arrivano anche con Carify chiusa, ogni mattina verso le 9.'
              : needsInstall
              ? "Su iPhone le notifiche funzionano con Carify aggiunta alla Home: in Safari tocca Condividi › Aggiungi a Home, poi apri l'app da lì."
              : notificationsSupported
              ? ''
              : 'Questo browser non supporta le notifiche: usa Chrome, Edge o Safari aggiornati.'}
          </T>
        )}
      </View>

      <CalendarSection />

      <View>
        <Overline>DATI</Overline>
        <Card style={{ paddingVertical: 4 }}>
          <LinkRow icon="car-multiple" title="Gestisci veicoli" desc="Aggiungi, modifica o elimina i tuoi veicoli" onPress={() => router.navigate('/')} />
          <Divider />
          <LinkRow icon="file-pdf-box" title="Esporta report spese" desc="PDF da condividere o per il commercialista" onPress={() => router.push('/report')} />
          {webBackupAvailable && (
            <>
              <Divider />
              <LinkRow
                icon="content-save-outline"
                title="Salva un backup"
                desc={store.account ? 'Copia di veicoli, spese e scadenze in un file (i dati sono già anche nel tuo account)' : 'Copia di veicoli, spese e scadenze in un file: senza account è l’unica copia fuori da questo telefono'}
                onPress={exportBackupWeb}
              />
              <Divider />
              <LinkRow icon="folder-open-outline" title="Ripristina un backup" desc="Recupera i dati da un file di backup di Carify" onPress={importBackupWeb} />
            </>
          )}
          {desktopApp && (
            <>
              <Divider />
              <LinkRow icon="content-save-outline" title="Esporta backup" desc="Salva una copia di veicoli, spese e scadenze in un file" onPress={() => desktopApp?.exportBackup()} />
              <Divider />
              <LinkRow icon="folder-open-outline" title="Importa backup" desc="Ripristina i dati da un file di backup di Carify" onPress={() => desktopApp?.importBackup()} />
            </>
          )}
        </Card>
        <T v="bodySm" c={colors.ink3} style={{ marginTop: 6 }}>
          {store.account
            ? `I dati sono salvati su questo ${deviceWord} e nel tuo account.`
            : `I dati sono salvati solo su questo ${deviceWord}${webBackupAvailable ? ': ogni tanto salva un backup.' : '.'}`}
        </T>
      </View>

      <Pressable onPress={resetData} style={(st) => [styles.danger, pointer, desktop && styles.dangerDesktop, isHovered(st) && { backgroundColor: '#2a1416' }]}>
        <Icon name="trash-can-outline" size={18} color={colors.danger} />
        <T v="labelLg" c={colors.danger}>
          Elimina tutti i dati
        </T>
      </Pressable>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.tertiary }} />
        <T v="technical" c={colors.ink2}>
          CARIFY {desktopApp ? 'PER PC ' : ''}V{desktopApp?.version ?? Constants.expoConfig?.version ?? '1.0.0'}
        </T>
      </View>
    </Screen>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function syncView(sync: SyncInfo): { badge: string; color: string; icon: IconName; tone: Tone; text: string } {
  const when = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return sameDay(d, new Date()) ? `oggi alle ${hhmm(iso)}` : `${dmy(iso)} alle ${hhmm(iso)}`;
  };
  switch (sync.status) {
    case 'syncing':
      return { badge: 'IN CORSO', color: colors.tertiary, icon: 'cloud-sync-outline', tone: 'tertiary', text: 'Sincronizzazione in corso…' };
    case 'synced':
      return { badge: 'SINCRONIZZATO', color: colors.tertiary, icon: 'cloud-check-outline', tone: 'tertiary', text: sync.lastSync ? `Ultima sincronizzazione ${when(sync.lastSync)}` : 'Dati sincronizzati' };
    case 'offline':
      return { badge: 'OFFLINE', color: colors.warning, icon: 'cloud-off-outline', tone: 'warning', text: 'Nessuna connessione: le modifiche restano qui e partono appena torni online' };
    case 'error':
      return { badge: 'ERRORE', color: colors.danger, icon: 'cloud-alert-outline', tone: 'primary', text: sync.error ?? 'Sincronizzazione non riuscita' };
    default:
      return { badge: 'CONNESSIONE', color: colors.ink2, icon: 'cloud-outline', tone: 'neutral', text: 'Collegamento al cloud…' };
  }
}

function AccountSection() {
  const store = useStore();
  const auth = useAuth();
  const [linking, setLinking] = useState(false);
  const methods = store.account?.methods ?? [];
  const hasPassword = methods.includes('password');
  const linkGoogle = async () => {
    if (linking) return;
    setLinking(true);
    try {
      const r = await auth.linkGoogle();
      if (r === 'redirect') return; // la pagina sta andando su Google
      if (r === 'ok') notify('Google collegato', "D'ora in poi puoi accedere a Carify anche con Google.");
    } catch (e) {
      notify('Collega Google', cloudErrorMessage(e));
    }
    setLinking(false);
  };
  const { account, sync } = store;
  const device = Platform.OS === 'web' ? 'computer' : 'telefono';

  if (!account) {
    return (
      <View>
        <Overline right="NON COLLEGATO" rightColor={colors.ink2}>
          ACCOUNT E SINCRONIZZAZIONE
        </Overline>
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <IconBox name="cloud-off-outline" />
            <View style={{ flex: 1 }}>
              <T v="labelLg">I dati sono solo su questo {device}</T>
              <T v="bodySm" c={colors.ink2}>
                Con un account usi Carify anche sul web e sul PC, con gli stessi dati, e non li perdi se cambi telefono.
              </T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Accedi" icon="login" variant="secondary" onPress={() => router.push({ pathname: '/login', params: { mode: 'accedi' } })} style={{ flex: 1 }} />
            <Button label="Crea account" icon="account-plus-outline" onPress={() => router.push({ pathname: '/login', params: { mode: 'registrati' } })} style={{ flex: 1 }} />
          </View>
        </Card>
      </View>
    );
  }

  const st = syncView(sync);
  const title = account.email || 'Account Carify';

  const signOut = () =>
    confirm(
      "Uscire dall'account?",
      `I tuoi dati restano nell'account e vengono tolti da questo ${device}. Li ritrovi accedendo di nuovo.`,
      'Esci',
      async () => {
        if ((await store.signOut()) === 'unsynced') {
          confirm(
            'Modifiche non sincronizzate',
            `Alcune modifiche fatte su questo ${device} non sono ancora arrivate al cloud (forse sei offline). Se esci adesso andranno perse.`,
            'Esci comunque',
            () => store.signOut(true),
            true,
          );
        }
      },
      true,
    );

  return (
    <View>
      <Overline right={st.badge} rightColor={st.color}>
        ACCOUNT E SINCRONIZZAZIONE
      </Overline>
      <Card style={{ paddingVertical: 4 }}>
        <View style={styles.row}>
          <IconBox name={st.icon} tone={st.tone} />
          <View style={{ flex: 1 }}>
            <T v="labelLg" numberOfLines={1}>
              {title}
            </T>
            <T v="bodySm" c={colors.ink2}>
              {st.text}
            </T>
          </View>
          {sync.status !== 'syncing' && sync.status !== 'loading' && <IconButton name="refresh" label="Sincronizza ora" onPress={store.syncNow} />}
        </View>
        <Divider />
        {auth.google && !methods.includes('google') && (
          <>
            <LinkRow icon="google" title={linking ? 'Attendi…' : 'Collega Google'} desc="Per accedere a Carify anche con il tuo account Google" onPress={linkGoogle} />
            <Divider />
          </>
        )}
        {hasPassword ? (
          <>
            <LinkRow icon="lock-reset" title="Cambia password" desc="Scegli una nuova password (gli altri dispositivi dovranno accedere di nuovo)" onPress={() => router.push({ pathname: '/login', params: { mode: 'cambia' } })} />
            <Divider />
            <LinkRow icon="key-variant" title="Nuovo codice di recupero" desc="Serve se dimentichi la password: creane uno se hai perso il vecchio" onPress={() => router.push({ pathname: '/login', params: { mode: 'codice' } })} />
          </>
        ) : (
          <LinkRow icon="lock-plus-outline" title="Imposta una password" desc="Hai creato l'account con Google: con una password accedi anche con email e password" onPress={() => router.push({ pathname: '/login', params: { mode: 'cambia' } })} />
        )}
        <Divider />
        <LinkRow icon="logout" title="Esci dall'account" desc={`I dati restano nell'account e vengono tolti da questo ${device}`} onPress={signOut} />
        <Divider />
        <LinkRow icon="account-remove-outline" title="Elimina account" desc="Cancella per sempre l'account e i dati sul server" onPress={() => router.push({ pathname: '/login', params: { mode: 'elimina' } })} />
      </Card>
    </View>
  );
}

function Row({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name={icon} size={14} />
      <T v="bodySm" numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </T>
    </View>
  );
}

function LinkRow({ icon, title, desc, onPress }: { icon: IconName; title: string; desc: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={(st) => [styles.row, pointer, isHovered(st) && { opacity: 0.85 }, st.pressed && { opacity: 0.7 }]}>
      <IconBox name={icon} />
      <View style={{ flex: 1 }}>
        <T v="labelLg">{title}</T>
        <T v="bodySm" c={colors.ink2}>
          {desc}
        </T>
      </View>
      <Icon name="chevron-right" size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface2, borderRadius: radius.lg, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  dangerDesktop: { alignSelf: 'flex-start', height: 36, paddingHorizontal: 16, borderRadius: 6 },
  danger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: radius.lg, borderWidth: 1, borderColor: '#4a1e22', backgroundColor: '#1c1011' },
});

/** Calendario sincronizzato: un calendario "Carify" nel Calendario di Apple (o Google, Outlook) che si aggiorna da solo. */
function CalendarSection() {
  const { id, linked, busy, link, unlink } = useCalendarSync();
  const [copied, setCopied] = useState(false);
  if (id === undefined) return null;
  const copy = async () => {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(feedHttpsUrl(id));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Indirizzo del calendario', feedHttpsUrl(id));
    }
  };
  return (
    <View>
      <Overline right={linked ? 'COLLEGATO' : 'NON COLLEGATO'} rightColor={linked ? colors.tertiary : colors.ink2}>
        CALENDARIO
      </Overline>
      <Card style={{ paddingVertical: 4 }}>
        <View style={styles.row}>
          <IconBox name="calendar-sync" />
          <View style={{ flex: 1 }}>
            <T v="labelLg">Sincronizza con il Calendario</T>
            <T v="bodySm" c={colors.ink2}>
              Appuntamenti e scadenze in un calendario «Carify», aggiornato da solo a ogni modifica
            </T>
          </View>
          <Toggle value={linked} onChange={(on) => (busy ? undefined : on ? link() : unlink())} />
        </View>
        {linked && Platform.OS === 'web' && (
          <>
            <Divider />
            <View style={{ paddingVertical: 12, flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button label="Apri di nuovo nel Calendario" icon="calendar-import" variant="secondary" size="sm" onPress={link} />
              <Button label={copied ? 'Copiato' : 'Copia indirizzo'} icon={copied ? 'check' : 'content-copy'} variant="ghost" size="sm" onPress={copy} />
            </View>
          </>
        )}
      </Card>
      <T v="bodySm" c={colors.ink3} style={{ marginTop: 6 }}>
        {linked
          ? `Il Calendario controlla gli aggiornamenti circa ogni ora. Per Google Calendar o Outlook usa "Copia indirizzo" e aggiungilo come calendario da URL. Se scolleghi, elimina anche l'iscrizione "Carify" nel Calendario.`
          : 'Su iPhone si apre il Calendario: conferma con "Iscriviti". Le notifiche dei promemoria arrivano da Carify.'}
      </T>
    </View>
  );
}
