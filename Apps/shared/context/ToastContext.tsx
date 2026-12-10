import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { CheckCircle2, XCircle } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../ui/Text';

type Toast = { success: (m: string) => void; error: (m: string) => void };
const ToastContext = createContext<Toast | null>(null);
export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; type: 'success' | 'error'; message: string }[]>([]);
  const insets = useSafeAreaInsets();

  const push = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, type, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const value = useMemo(() => ({ success: (m: string) => push('success', m), error: (m: string) => push('error', m) }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* sits above the bottom tab bar */}
      <View pointerEvents="none" className="absolute left-4 right-4 gap-2" style={{ bottom: insets.bottom + 80 }}>
        {toasts.map((t) => (
          <View key={t.id} className="flex-row items-start gap-2 rounded-xl border border-[#e6ebf3] bg-white px-4 py-3 shadow-lg">
            {t.type === 'success' ? <CheckCircle2 size={16} color="#16a34a" /> : <XCircle size={16} color="#dc2626" />}
            <Text className="flex-1 text-[13.5px]">{t.message}</Text>
          </View>
        ))}
      </View>
    </ToastContext.Provider>
  );
}
