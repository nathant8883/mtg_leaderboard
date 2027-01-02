/** A page whose lists can run to hundreds of rows: what is above them, then each list as a group of its own, drawn as it nears the screen. */
import type { ReactElement, ReactNode } from 'react';
import { RefreshControl, SectionList, View } from 'react-native';

import { ListHead } from '@/features/admin/parts';
import { makeStyles, useTheme } from '@/theme';
import { elevationStyle, Screen, useRefreshTint } from '@/ui';

export interface ListRow {
  key: string;
  render: () => ReactNode;
}

export interface ListSection {
  key: string;
  /** Written over it with how many it holds. Without one it follows what is above. */
  label?: string;
  rows: readonly ListRow[];
}

export interface ListPageProps {
  /** Above the lists. */
  head: ReactElement;
  sections: readonly ListSection[];
  refreshing: boolean;
  onRefresh: () => void;
  testID?: string;
}

export function ListPage({ head, sections, refreshing, onRefresh, testID }: ListPageProps) {
  const styles = useStyles();
  const { name } = useTheme();
  const tint = useRefreshTint();
  return (
    <Screen scroll={false} gutter={false} testID={testID}>
      <SectionList
        style={styles.fill}
        contentContainerStyle={styles.content}
        sections={sections.map((section) => ({ ...section, data: section.rows }))}
        keyExtractor={(row) => row.key}
        ListHeaderComponent={head}
        renderSectionHeader={({ section }) => (section.label ? <ListHead label={section.label} count={section.rows.length} /> : <View style={styles.gap} />)}
        renderItem={({ item, index, section }) => (
          <View style={[styles.row, elevationStyle(name, 1), index === 0 && styles.first, index === section.data.length - 1 && styles.last]}>
            {index > 0 ? <View style={styles.hairline} /> : null}
            {item.render()}
          </View>
        )}
        stickySectionHeadersEnabled={false}
        initialNumToRender={12}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...tint} />}
      />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  fill: { flex: 1 },
  // Room at the end so the last thing clears the tab bar's raised disc
  content: { paddingHorizontal: space.gutter, paddingBottom: space[8] },
  gap: { height: space[3] },
  // Rows one after the other, in the look of a Group
  row: { backgroundColor: colors.bgSurface, overflow: 'hidden' },
  first: { borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm },
  last: { borderBottomLeftRadius: radius.sm, borderBottomRightRadius: radius.sm },
  hairline: { height: 1, marginLeft: space[4], marginBottom: -1, backgroundColor: colors.lineSubtle, zIndex: 1 },
}));
