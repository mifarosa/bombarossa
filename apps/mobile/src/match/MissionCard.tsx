import { View } from 'react-native';
import { BOSS_FUSE, LEVELS, type Level } from '@bombarossa/game-core';
import type { IconName } from '../render/icons';
import { useSettings } from '../settings';
import { Foe, Icon, Moving } from '../Sprite';
import { Button, Popup, T } from '../ui';

export interface Mission {
  title: string;
  text: string;
  icon: IconName;
  level: Level;
  chicks?: number;
}

/** What a level is about, in one short sentence. */
export function missionOf(index: number): Mission {
  const level = LEVELS[index];
  const base = { title: level.name, level, chicks: level.chicks };
  if (level.goal === 'rescue') return { ...base, icon: 'chick', text: `${level.chicks} civciv kayboldu! Sandıkların altına bak, onları yuvaya götür.` };
  if (level.goal === 'survive') return { ...base, icon: 'shield', text: `Durmadan geliyorlar! ${level.seconds} saniye dayan.` };
  if (level.goal === 'boss') return { ...base, icon: 'fuse', text: "Gümbür'ün fitili yanıyor, o yüzden çok huysuz! Bombalarla fitilini kopar, rahatlasın." };
  if (level.dark) return { ...base, icon: 'moon', text: 'Burası karanlık! Parlayan gözlere dikkat et, hepsini yakala.' };
  return { ...base, icon: 'door', text: 'Hepsini yakala, saklı kapıyı bul!' };
}

export function MissionCard({ mission, onStart }: { mission: Mission; onStart: () => void }) {
  const { theme } = useSettings();
  const { level } = mission;
  const color = theme.ui.panelText;
  const foes = Object.keys(level.enemies) as Array<keyof Level['enemies']>;
  return (
    <Popup>
      {level.goal === 'boss' ? (
        <Moving
          width={210}
          height={210}
          style={{ alignSelf: 'center' }}
          draw={(p, t) => theme.drawBoss(p, { x: 1.95, y: 2.75, z: 0, fuse: BOSS_FUSE, mode: 'rest', hurt: false, landing: null }, t, { cell: 48, quality: 2 })}
        />
      ) : (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
          <Icon name={mission.icon} size={84} color={mission.icon === 'moon' ? '#f7b52c' : color} />
          {foes.map((kind) => (
            <Foe key={kind} kind={kind} size={58} />
          ))}
        </View>
      )}
      <T bold size={30} center color={color}>
        {mission.title}
      </T>
      <T size={20} center color={color}>
        {mission.text}
      </T>
      <Button variant="primary" icon="play" label="Hazırım!" onPress={onStart} />
    </Popup>
  );
}
