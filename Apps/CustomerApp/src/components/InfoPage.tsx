import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { C, Page, Screen, Text, type IconType } from '@aftenza/shared/ui';

export type InfoSection = { icon: IconType; title: string; paras?: string[]; bullets?: [string, string][] };

/** Public text page (terms, privacy, support): reachable before login, so it brings its own safe-area padding. */
export function InfoPage({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  return (
    <View className="flex-1 bg-[#f7f9fd]" style={{ paddingTop: insets.top + 8 }}>
      <Page>
        <Screen back={user ? '/profile' : '/login'} title={title} subtitle={subtitle}>{children}</Screen>
      </Page>
    </View>
  );
}

export function InfoSections({ sections }: { sections: InfoSection[] }) {
  return (
    <View className="gap-3">
      {sections.map((s) => (
        <View key={s.title} className="gap-2 rounded-2xl border border-[#e5ebf5] bg-white p-4">
          <View className="flex-row items-center gap-2">
            <s.icon size={16} color={C.primary} />
            <Text className="flex-1 text-[14.5px] font-bold">{s.title}</Text>
          </View>
          {(s.paras || []).map((p) => <Text key={p} className="text-[13px] leading-relaxed text-[#5d667a]">{p}</Text>)}
          {(s.bullets || []).map(([b, rest]) => (
            <View key={b} className="flex-row gap-2 pl-1">
              <Text className="text-[12.5px] text-[#475467]">•</Text>
              <Text className="flex-1 text-[12.5px] text-[#475467]"><Text className="text-[12.5px] font-semibold text-[#344054]">{b}</Text> {rest}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
