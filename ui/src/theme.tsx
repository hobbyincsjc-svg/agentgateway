import { App as AntApp, theme as antdTheme, ConfigProvider, type ThemeConfig } from 'antd';
import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

// Mirrors the :root and [data-theme='dark'] vars in styles.css. `primary` is the fill (white text on
// it), `primaryText` the ink; dark mode needs both because no one ember orange passes 4.5:1 for each.
const palettes = {
	light: {
		primary: '#e8590c',
		primaryText: '#c2410c',
		primaryStrong: '#9a3412',
		bg: '#f3f5f8',
		surface: '#ffffff',
		surface2: '#ebeef3',
		text: '#0f172a',
		muted: '#64748b',
		line: '#e2e8f0',
		lineStrong: '#94a3b8',
		accentSoft: '#fff1e7',
		ok: '#027a48',
		okBg: '#ecfdf3',
		warn: '#b7791f',
		warnText: '#92400e',
		warnBg: '#fff7e6',
		bad: '#b42318',
		badBg: '#fff0ee',
		info: '#175cd3',
		infoBg: '#eff8ff',
		// surface-2 55% over surface, as the old table header.
		tableHeaderBg: '#f1f4f8',
		buttonBorder: '#cbd5e1',
		popoverShadow: '0 10px 28px rgb(15 23 42 / 0.1)',
		// Selected menu option: a deeper tint than hover, 6:1 text.
		optionSelectedBg: '#ffd8bf',
		optionSelectedText: '#9a3412',
		tagBg: 'rgba(15, 23, 42, 0.07)',
		tagText: 'rgba(15, 23, 42, 0.85)'
	},
	dark: {
		primary: '#f97316',
		primaryText: '#fdba74',
		primaryStrong: '#fdba74',
		bg: '#080b11',
		surface: '#11161f',
		surface2: '#1b222e',
		text: '#f1f5f9',
		muted: '#94a3b8',
		line: '#243041',
		lineStrong: '#64748b',
		accentSoft: '#2a160c',
		ok: '#63d799',
		okBg: '#14251b',
		warn: '#f2bd5c',
		warnText: '#f2bd5c',
		warnBg: '#2b2315',
		bad: '#ff8a7a',
		badBg: '#2c1918',
		info: '#84caff',
		infoBg: '#102235',
		tableHeaderBg: '#161c27',
		buttonBorder: '#334155',
		popoverShadow: '0 12px 30px rgb(0 0 0 / 0.34)',
		optionSelectedBg: '#7c2d12',
		optionSelectedText: '#ffedd5',
		tagBg: 'rgba(241, 245, 249, 0.07)',
		tagText: 'rgba(241, 245, 249, 0.85)'
	}
} as const;

function themeConfig(mode: ThemeMode): ThemeConfig {
	const c = palettes[mode];
	const control = { colorBorder: c.lineStrong, colorTextPlaceholder: c.muted };
	return {
		algorithm: mode === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
		token: {
			// Dialogs, drawers and popups appear instantly, as the old ones did.
			motion: false,
			// Selects, menus, pickers and tooltips share the old popover shadow.
			boxShadowSecondary: c.popoverShadow,
			// Drawer and dialog backdrops, as the old ones.
			colorBgMask: 'rgb(3 7 18 / 0.35)',
			colorPrimary: c.primary,
			colorBgBase: c.bg,
			colorTextBase: c.text,
			colorTextSecondary: c.muted,
			colorTextTertiary: c.muted,
			colorTextDescription: c.muted,
			colorBorder: c.line,
			colorBorderSecondary: c.line,
			// antd derives this from colorBgBase, which tints it blue in dark mode.
			colorBorderDisabled: c.line,
			colorBgLayout: c.bg,
			colorBgContainer: c.surface,
			colorBgElevated: c.surface,
			colorSuccess: c.ok,
			colorSuccessBg: c.okBg,
			colorSuccessText: c.ok,
			colorWarning: c.warn,
			colorWarningBg: c.warnBg,
			colorWarningText: c.warnText,
			colorError: c.bad,
			colorErrorBg: c.badBg,
			colorErrorText: c.bad,
			colorInfo: c.info,
			colorInfoBg: c.infoBg,
			colorInfoText: c.info,
			colorLink: c.primaryText,
			colorLinkHover: c.primaryText,
			fontFamily: 'var(--font-sans)',
			controlHeight: 36,
			borderRadius: 10
		},
		components: {
			Alert: {
				defaultPadding: '12px 14px',
				withDescriptionPadding: '12px 14px',
				withDescriptionIconSize: 18,
				borderRadiusLG: 12
			},
			Breadcrumb: {
				itemColor: c.muted,
				separatorColor: c.muted,
				lastItemColor: c.text,
				separatorMargin: 6
			},
			Button: {
				fontWeight: 500,
				paddingInline: 14,
				contentFontSizeSM: 12,
				paddingInlineSM: 8,
				borderRadius: 10,
				defaultBorderColor: c.buttonBorder,
				defaultColor: c.text,
				// Hover and press only shade the background, as the old buttons did.
				defaultHoverBg: c.surface2,
				defaultHoverColor: c.text,
				defaultHoverBorderColor: c.buttonBorder,
				defaultActiveBg: c.surface2,
				defaultActiveColor: c.text,
				defaultActiveBorderColor: c.buttonBorder,
				colorPrimaryHover: c.primaryStrong,
				colorPrimaryActive: c.primaryStrong,
				// Disabled buttons fade instead (styles.css), so keep their enabled colours.
				colorBgContainerDisabled: c.surface,
				colorTextDisabled: c.text,
				borderColorDisabled: c.buttonBorder,
				dangerShadow: 'none',
				defaultShadow: 'none',
				primaryShadow: 'none'
			},
			Tag: { defaultBg: c.tagBg, defaultColor: c.tagText, fontSizeSM: 11, borderRadiusSM: 6 },
			Empty: { colorTextDescription: c.text },
			Checkbox: { colorBorder: c.lineStrong },
			Switch: { colorTextQuaternary: c.lineStrong, colorTextTertiary: c.muted },
			Layout: { bodyBg: c.bg, siderBg: 'transparent', headerBg: 'transparent' },
			Menu: {
				itemBg: 'transparent',
				subMenuItemBg: 'transparent',
				itemColor: c.muted,
				itemHoverColor: c.text,
				itemHoverBg: c.surface2,
				itemActiveBg: c.accentSoft,
				itemSelectedBg: c.accentSoft,
				itemSelectedColor: c.primaryText,
				groupTitleColor: c.muted,
				activeBarBorderWidth: 0,
				itemHeight: 30,
				// Vertical margins collapse, so 2 gives the old 2px gap between items.
				itemMarginBlock: 2,
				itemMarginInline: 0,
				itemBorderRadius: 8,
				itemPaddingInline: 10,
				iconMarginInlineEnd: 10
			},
			// The old inputs used the browser's normal line height, which sets textarea height.
			Input: {
				...control,
				lineHeight: 17 / 14,
				paddingBlock: 9,
				paddingInline: 10,
				borderRadius: 10
			},
			InputNumber: { ...control, borderRadius: 10 },
			Select: {
				...control,
				controlHeight: 40,
				// Arrow and clear icons, which were text-coloured before.
				colorTextQuaternary: c.text,
				// Active options use the soft ember tint; selected ones a deeper amber.
				optionHeight: 36,
				optionPadding: '7px 8px',
				optionActiveBg: c.accentSoft,
				optionSelectedBg: c.optionSelectedBg,
				optionSelectedColor: c.optionSelectedText,
				optionSelectedFontWeight: 500,
				controlItemBgActiveHover: c.optionSelectedBg,
				borderRadiusLG: 10
			},
			DatePicker: { ...control, colorTextQuaternary: c.text, presetsWidth: 180, borderRadius: 10 },
			Dropdown: {
				paddingBlock: 8,
				controlPaddingHorizontal: 10,
				fontSize: 13,
				lineHeight: 16 / 13,
				paddingXXS: 6,
				borderRadiusSM: 8,
				controlItemBgHover: c.surface2
			},
			// Paddings and the footer divider live in styles.css (.confirm-dialog).
			Modal: {
				titleFontSize: 16,
				titleLineHeight: 21 / 16,
				fontWeightStrong: 700,
				borderRadiusLG: 16
			},
			Tooltip: {
				colorBgSpotlight: c.surface,
				colorTextLightSolid: c.text,
				fontSize: 12,
				maxWidth: 260,
				borderRadius: 8
			},
			Tabs: {
				itemSelectedColor: c.primaryText,
				itemHoverColor: c.primaryText,
				inkBarColor: c.primaryText
			},
			Radio: {
				colorPrimary: c.primaryText,
				colorPrimaryHover: c.primaryText,
				colorBorder: c.lineStrong
			},
			Segmented: {
				trackBg: c.surface2,
				itemColor: c.muted,
				itemHoverColor: c.text,
				itemSelectedBg: c.accentSoft,
				itemSelectedColor: c.primaryText,
				// Outlines the selected option so it reads at a glance in both themes.
				boxShadowTertiary: `0 0 0 1px ${c.primaryText}`,
				borderRadius: 10
			},
			// Uppercase and letter-spacing for headers live in styles.css (no tokens for them).
			Table: {
				headerBg: c.tableHeaderBg,
				headerColor: c.muted,
				headerSplitColor: 'transparent',
				fontWeightStrong: 600,
				cellPaddingBlock: 11,
				cellPaddingInline: 10,
				cellPaddingBlockMD: 11,
				cellPaddingInlineMD: 10,
				cellPaddingBlockSM: 9,
				cellPaddingInlineSM: 10,
				lineHeight: 1.25,
				rowHoverBg: `${c.text}14`,
				borderRadius: 12
			}
		}
	};
}

function initialTheme(): ThemeMode {
	const stored = localStorage.getItem('theme');
	if (stored === 'light' || stored === 'dark') return stored;
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const ThemeContext = createContext<{ theme: ThemeMode; toggleTheme: () => void }>({
	theme: 'light',
	toggleTheme: () => {}
});

export function useTheme() {
	return useContext(ThemeContext);
}

export function ThemeProvider(props: { children: ReactNode }) {
	const [theme, setTheme] = useState(initialTheme);
	useEffect(() => {
		document.documentElement.dataset.theme = theme;
	}, [theme]);
	function toggleTheme() {
		const next = theme === 'dark' ? 'light' : 'dark';
		localStorage.setItem('theme', next);
		setTheme(next);
	}
	return (
		<ThemeContext.Provider value={{ theme, toggleTheme }}>
			{/* virtual={false}: virtual lists render options without role="option". */}
			<ConfigProvider
				theme={themeConfig(theme)}
				virtual={false}
				wave={{ disabled: true }}
				tag={{ variant: 'filled' }}
			>
				<AntApp component={false}>{props.children}</AntApp>
			</ConfigProvider>
		</ThemeContext.Provider>
	);
}
