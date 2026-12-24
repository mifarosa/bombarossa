import { StyleSheet, View } from 'react-native';
import { BOSS_FUSE, type Loadout, type RenderFrame } from '@bombarossa/game-core';
import type { IconName } from '../render/icons';
import { useSettings } from '../settings';
import { Foe, Hero, Icon } from '../Sprite';
import { IconButton, T } from '../ui';

export interface HudState {
  players: Array<{ id: number; name: string; hat: number; alive: boolean }>;
  mode: RenderFrame['mode'];
  secondsLeft: number | null;
  shrinking: boolean;
  lives: number;
  /** Kinds of the enemies that are left. */
  foes: RenderFrame['enemies'][number]['kind'][];
  goal: RenderFrame['goal'];
  chicks: { found: number; total: number };
  /** Pieces of fuse the boss has left, or null when there is no boss. */
  fuse: number | null;
  exitOpen: boolean;
  loadout: Loadout;
  over: boolean;
  winner: number | null;
  fps: number;
  level: number;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Stat({ icon, value }: { icon: IconName; value?: number }) {
  const { theme } = useSettings();
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={24} color={theme.ui.playText} detail={theme.ui.play} />
      {value !== undefined && (
        <T bold size={18} color={theme.ui.playText}>
          {value}
        </T>
      )}
    </View>
  );
}

/** Progress of a rescue, survive or boss mission. */
function Mission({ hud }: { hud: HudState }) {
  const { theme } = useSettings();
  if (hud.goal === 'rescue') {
    const { found, total } = hud.chicks;
    return (
      <View style={styles.row} accessible accessibilityLabel={`${total} civcivden ${found} tanesi bulundu`}>
        {Array.from({ length: total }, (_, i) => (
          <Icon key={i} name="chick" size={30} color={theme.ui.ink} style={i < found ? undefined : { opacity: 0.35 }} />
        ))}
        {hud.exitOpen && (
          <T bold size={18} color="#ffd23f">
            Yuvaya!
          </T>
        )}
      </View>
    );
  }
  if (hud.goal === 'boss') {
    return (
      <View style={styles.row} accessible accessibilityLabel={`Gümbür'ün fitili: ${hud.fuse ?? 0} parça`}>
        <Icon name="fuse" size={24} color={theme.ui.playText} />
        {Array.from({ length: BOSS_FUSE }, (_, i) => (
          <View key={i} style={[styles.knot, { borderColor: theme.ui.ink, backgroundColor: i < (hud.fuse ?? 0) ? '#ffb45e' : '#ffffff26' }]} />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <Icon name="shield" size={26} color={theme.ui.playText} detail={theme.ui.play} />
      <T bold size={18} color="#ffd23f">
        Dayan!
      </T>
    </View>
  );
}

export function Hud({ hud, you, note, onPause }: { hud: HudState | null; you: number; note?: string; onPause: () => void }) {
  const { theme } = useSettings();
  const text = theme.ui.playText;
  const hurry = !!hud && hud.secondsLeft !== null && (hud.shrinking || hud.secondsLeft <= 20);
  const adventure = hud?.mode === 'adventure';
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <IconButton icon="pause" label="Durdur" onPress={onPause} size={54} />
        <View style={styles.middle}>
          {adventure && (
            <View style={styles.row} accessible accessibilityLabel={`${hud.lives} can`}>
              {Array.from({ length: hud.lives }, (_, i) => (
                <Icon key={i} name="heart" size={30} color={theme.ui.heart} />
              ))}
            </View>
          )}
          {!adventure &&
            hud?.players.map((p) => (
              <View key={p.id} style={[styles.rival, p.id === you && { backgroundColor: '#ffffff33' }]}>
                <Hero size={34} hat={p.hat} color={theme.playerColors[p.id % theme.playerColors.length]} faded={!p.alive} />
              </View>
            ))}
        </View>
        {hud && hud.secondsLeft !== null && (
          <View style={[styles.clock, { backgroundColor: hurry ? theme.ui.primary : theme.ui.panel, borderColor: theme.ui.ink }]}>
            <T bold size={22} color={hurry ? theme.ui.primaryText : theme.ui.panelText}>
              {clock(hud.secondsLeft)}
            </T>
          </View>
        )}
      </View>
      {hud && (
        <View style={[styles.row, styles.second]}>
          {adventure && hud.goal !== 'clear' && <Mission hud={hud} />}
          {adventure &&
            hud.goal === 'clear' &&
            (hud.foes.length > 0 ? (
              <View style={styles.row} accessible accessibilityLabel={`${hud.foes.length} düşman kaldı`}>
                {hud.foes.map((kind, i) => (
                  <Foe key={`${kind}${i}`} kind={kind} size={28} />
                ))}
              </View>
            ) : (
              <T bold size={18} color="#ffd23f">
                {hud.exitOpen ? 'Kapı açık, koş!' : 'Kapıyı bul!'}
              </T>
            ))}
          {!adventure && (
            <T size={17} color={text} numberOfLines={1} style={{ flexShrink: 1 }}>
              {hud.shrinking ? 'Dikkat, duvarlar düşüyor!' : note}
            </T>
          )}
          <View style={{ flex: 1 }} />
          <Stat icon="bomb" value={hud.loadout.maxBombs} />
          <Stat icon="range" value={hud.loadout.range} />
          {hud.loadout.kick && <Stat icon="kick" />}
          {hud.loadout.throw && <Stat icon="throw" />}
          {hud.loadout.remote && <Stat icon="remote" />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 8, gap: 6, zIndex: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  second: { minHeight: 30, gap: 8 },
  middle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6 },
  rival: { borderRadius: 14, paddingHorizontal: 2, paddingBottom: 2 },
  clock: { borderWidth: 3, borderRadius: 18, paddingHorizontal: 12, minWidth: 78, height: 46, alignItems: 'center', justifyContent: 'center' },
  knot: { width: 13, height: 18, borderRadius: 5, borderWidth: 2, marginRight: -1 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
