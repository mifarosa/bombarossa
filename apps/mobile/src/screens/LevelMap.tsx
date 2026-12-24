import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BOSS_FUSE, LEVELS, type EnemyKind, type Level } from '@bombarossa/game-core';
import { starPoints, type IconName } from '../render/icons';
import type { Painter } from '../render/painter';
import { useSettings } from '../settings';
import { sounds } from '../sound';
import { Foe, Hero, Icon, Moving, Stars, Still } from '../Sprite';
import { Chunky, Screen, T } from '../ui';

const STEP = 132;
const TOP = 330;
const BOTTOM = 110;
const NODE = 88;
/** The last level is Gümbür himself, at the end of the fuse. */
const NODES = LEVELS.length - 1;
const HEIGHT = TOP + BOTTOM + STEP * (NODES - 1);
const BOSS_CELL = 58;
const BOSS_BOX = { width: 240, height: 260 };

/** The fuse swings from side to side; `at` is a level index and may be fractional. */
function fuseAt(at: number, width: number): { x: number; y: number } {
  return { x: width / 2 + Math.sin(at * 1.25 + 0.6) * width * 0.2, y: HEIGHT - BOTTOM - at * STEP };
}

/** Draws the fuse: burnt up to `lit`, still rope above it, all the way to Gümbür. */
function drawFuse(p: Painter, width: number, lit: number, ink: string, ash: string): void {
  const last = NODES - 1;
  const boots = { x: width / 2, y: BOSS_BOX.height - 6 };
  const points: Array<{ x: number; y: number; at: number }> = [];
  for (let at = -0.45; at <= last + 0.4; at += 0.045) points.push({ ...fuseAt(at, width), at });
  const from = points[points.length - 1];
  for (let k = 0.1; k <= 1.01; k += 0.1) {
    points.push({ x: from.x + (boots.x - from.x) * k, y: from.y + (boots.y - from.y) * k, at: last + 0.45 + k * 0.5 });
  }
  for (const pass of ['outline', 'core'] as const) {
    points.slice(1).forEach((b, i) => {
      const a = points[i];
      if (b.at <= lit) {
        // burnt: a thin crumbled trail
        if (pass === 'core' && i % 2 === 0) p.line(a.x, a.y, b.x, b.y, 7, ash);
      } else {
        const twist = i % 3 === 0 ? '#fff0cf' : '#e39a4f';
        p.line(a.x, a.y, b.x, b.y, pass === 'outline' ? 20 : 13, pass === 'outline' ? ink : twist);
      }
    });
  }
}

function drawSpark(p: Painter, size: number, t: number): void {
  const c = size / 2;
  const pulse = 1 + 0.12 * Math.sin(t / 160);
  p.circle(c, c, c * 0.9 * pulse, { color: '#ff9f1a', alpha: 0.35 });
  p.save();
  p.translate(c, c);
  p.rotate(t / 25);
  p.polygon(starPoints(0, 0, c * 0.8 * pulse, 0.45), '#ff7a2f');
  p.polygon(starPoints(0, 0, c * 0.5 * pulse, 0.5), '#ffe066');
  p.restore();
}

/** Marks levels whose task is something other than "catch them all". */
function missionIcon(level: Level): IconName | null {
  if (level.goal === 'rescue') return 'chick';
  if (level.goal === 'survive') return 'shield';
  return level.dark ? 'moon' : null;
}

export function LevelMap({ onBack, onStart }: { onBack: () => void; onStart: (level: number) => void }) {
  const { settings, starCount, theme } = useSettings();
  const { width, height } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const current = settings.unlockedLevel;
  const finished = (settings.stars[LEVELS.length - 1] ?? 0) > 0;
  const bossUp = current >= NODES;
  const lit = finished ? LEVELS.length + 1 : bossUp ? NODES - 0.1 : current + 0.42;
  const here = bossUp ? { x: width / 2, y: BOSS_BOX.height - 70 } : fuseAt(current, width);
  // The spark sits just past the current level, where the rope is still whole.
  const spark = bossUp ? { x: width / 2, y: BOSS_BOX.height + 4 } : fuseAt(current + 0.42, width);
  const heroOnRight = here.x >= width / 2;

  useEffect(() => {
    scroll.current?.scrollTo({ y: Math.max(0, here.y - height * 0.5), animated: false });
  }, []);

  return (
    <Screen
      title="Fitili izle"
      onBack={onBack}
      right={
        <View style={styles.count}>
          <Icon name="star" size={30} color={theme.ui.star} detail={theme.ui.ink} />
          <T bold size={22}>
            {starCount}
          </T>
        </View>
      }
    >
      <ScrollView ref={scroll} showsVerticalScrollIndicator={false}>
        <View style={{ width, height: HEIGHT }}>
          <Still
            id={`fuse ${lit} ${theme.id}`}
            width={width}
            height={HEIGHT}
            style={StyleSheet.absoluteFill}
            draw={(p) => drawFuse(p, width, lit, theme.ui.ink, theme.id === 'cartoon' ? '#b97f10' : '#6d64a8')}
          />
          {LEVELS.slice(0, NODES).map((level, i) => {
            const { x, y } = fuseAt(i, width);
            const locked = i > current;
            const isCurrent = i === current && !finished;
            const labelRight = x < width / 2;
            const foes = Object.entries(level.enemies) as Array<[EnemyKind, number]>;
            return (
              <View key={level.name}>
                <Chunky
                  label={locked ? `Bölüm ${i + 1}, kilitli` : `Bölüm ${i + 1}, ${level.name}`}
                  disabled={locked}
                  color={isCurrent ? theme.ui.primary : locked ? theme.ui.bgDeep : theme.ui.secondary}
                  radius={NODE / 2}
                  onPress={() => onStart(i)}
                  style={{ position: 'absolute', left: x - NODE / 2, top: y - NODE / 2, opacity: 1 }}
                  faceStyle={{ width: NODE, height: NODE }}
                >
                  {locked ? (
                    <Icon name="lock" size={40} color={theme.ui.text} detail={theme.ui.bgDeep} />
                  ) : (
                    <T bold size={42} color={isCurrent ? theme.ui.primaryText : theme.ui.secondaryText}>
                      {i + 1}
                    </T>
                  )}
                </Chunky>
                <View
                  pointerEvents="none"
                  style={[
                    styles.label,
                    { top: y - 44, width: width - (labelRight ? x : width - x) - NODE / 2 - 24, alignItems: labelRight ? 'flex-start' : 'flex-end' },
                    labelRight ? { left: x + NODE / 2 + 12 } : { right: width - x + NODE / 2 + 12 },
                    locked && { opacity: 0.55 },
                  ]}
                >
                  <T bold size={21} numberOfLines={1} adjustsFontSizeToFit>
                    {level.name}
                  </T>
                  {!locked && !isCurrent ? (
                    <Stars count={settings.stars[i] ?? 0} size={30} />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      {missionIcon(level) && <Icon name={missionIcon(level)!} size={38} color={theme.ui.text} detail={theme.ui.bg} />}
                      {foes.slice(0, 2).map(([kind]) => (
                        <Foe key={kind} kind={kind} size={42} />
                      ))}
                    </View>
                  )}
                </View>
              </View>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bossUp ? 'Son bölüm, Gümbür' : 'Gümbür uyuyor'}
            onPress={() => {
              sounds.play(bossUp ? 'thud' : 'boing');
              if (bossUp) onStart(LEVELS.length - 1);
            }}
            style={{ position: 'absolute', top: 0, left: width / 2 - BOSS_BOX.width / 2 }}
          >
            <Moving
              {...BOSS_BOX}
              draw={(p, t) =>
                theme.drawBoss(
                  p,
                  { x: BOSS_BOX.width / 2 / BOSS_CELL, y: 2.95, z: 0, fuse: finished ? 0 : BOSS_FUSE, mode: finished ? 'calm' : 'rest', hurt: false, landing: null },
                  t,
                  { cell: BOSS_CELL, quality: 2 },
                  !bossUp,
                )
              }
            />
          </Pressable>
          {bossUp && finished && (
            <View pointerEvents="none" style={{ position: 'absolute', top: 8, right: 14 }}>
              <Stars count={settings.stars[LEVELS.length - 1] ?? 0} size={30} />
            </View>
          )}
          {!finished && <Moving width={56} height={56} draw={(p, t) => drawSpark(p, 56, t)} style={{ position: 'absolute', left: spark.x - 28, top: spark.y - 28 }} />}
          {!finished && (
            <Hero size={74} hat={settings.hat} happy animate style={{ position: 'absolute', left: bossUp ? width / 2 + 78 : heroOnRight ? here.x + NODE * 0.36 : here.x - NODE * 0.36 - 74, top: here.y - 66 }} />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { position: 'absolute', gap: 4 },
});
