import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Popup, T } from './ui';
import { useSettings } from './settings';

const newQuestion = () => ({ a: 12 + Math.floor(Math.random() * 8), b: 6 + Math.floor(Math.random() * 4) });

/** Asks for something a young child can't do yet before opening grown-up things (settings, sharing). */
export function ParentGate({ onPass, onClose }: { onPass: () => void; onClose: () => void }) {
  const { theme } = useSettings();
  const [q, setQ] = useState(newQuestion);
  const [answer, setAnswer] = useState('');
  const [wrong, setWrong] = useState(false);
  const check = () => {
    if (Number(answer) === q.a * q.b) return onPass();
    setWrong(true);
    setAnswer('');
    setQ(newQuestion());
  };
  return (
    <Popup>
      <T bold size={26} center color={theme.ui.panelText}>
        Büyükler için
      </T>
      <T center color={theme.ui.panelText}>
        {wrong ? 'Olmadı, yeni bir soru geldi.' : 'Burası için bir büyüğünü çağır.'}
      </T>
      <T bold size={32} center color={theme.ui.panelText}>{`${q.a} × ${q.b} = ?`}</T>
      <Field label="" accessibilityLabel="Cevap" value={answer} onChangeText={setAnswer} keyboardType="number-pad" maxLength={3} autoFocus onSubmitEditing={check} style={{ textAlign: 'center', fontSize: 26 }} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button compact label="Geri" icon="back" variant="plain" onPress={onClose} style={{ flex: 1 }} />
        <Button compact label="Tamam" icon="next" variant="primary" disabled={answer === ''} onPress={check} style={{ flex: 1 }} />
      </View>
    </Popup>
  );
}
