// @ts-check
import { getPlanCapabilities } from './plan-capabilities.mjs'
/** @typedef {import('../lib/cinema-theme-types').CinemaThemeId} CinemaThemeId */
/** @typedef {import('../lib/cinema-theme-types').CinemaThemePalette} CinemaThemePalette */
/** @typedef {import('../lib/cinema-theme-types').CinemaThemeDefinition} CinemaThemeDefinition */
/** @type {CinemaThemePalette} */
const base = {
  background: '#090b10', platform: '#161820', carpet: '#241a20', dark: '#090a0d',
  wall: '#14151b', felt: '#272830', feltDark: '#1b1d25', wood: '#483631', trim: '#84654d', metal: '#353a41', curtain: '#481720', fabric: '#40252d',
  warm: '#ffe0ad', warmEmission: '#f4bd74', cool: '#b8d0ed', coolEmission: '#91b6e6',
  carpetBase: '#201d24', carpetThread: '#302934', carpetAccent: '#4a3138',
  sky: '#dce6ff', ground: '#30202a', keyLight: '#ffdec7', screenLight: '#bfd8ff',
}
/** @param {CinemaThemeId} id @param {string} name @param {string} description @param {Partial<CinemaThemePalette>} changes @returns {CinemaThemeDefinition} */
const theme = (id, name, description, changes) => Object.freeze({ id, name, description, palette: Object.freeze({ ...base, ...changes }) })
export const CINEMA_THEMES = Object.freeze({
  default: theme('default', 'Default', 'Không gian CineMind nguyên bản: ghế đỏ, vật liệu tối và ánh sáng ấm.', {}),
  classic: theme('classic', 'Classic Cinema', 'Gỗ nâu, rèm đỏ rượu và ánh đèn màu hổ phách.', {
    background: '#100b09', platform: '#211511', carpet: '#371a20', wall: '#221411', felt: '#422323', feltDark: '#301a1c',
    wood: '#67432b', trim: '#b39056', curtain: '#681e2b', fabric: '#4d2428', warm: '#ffe3af', warmEmission: '#dfaa58',
    cool: '#e6ccb0', coolEmission: '#ad8255', carpetBase: '#281719', carpetThread: '#42272c', carpetAccent: '#654237', ground: '#39211e', keyLight: '#ffdbaf',
  }),
  midnight: theme('midnight', 'Midnight', 'Xanh mực, vật liệu trầm và viền sáng lạnh dịu.', {
    background: '#050a15', platform: '#101a2b', carpet: '#142237', wall: '#0e192b', felt: '#1b2b45', feltDark: '#122039',
    wood: '#263549', trim: '#617993', curtain: '#172a43', fabric: '#1a2b3d', warm: '#c7d9ef', warmEmission: '#799bbb',
    cool: '#bacfed', coolEmission: '#638bbb', carpetBase: '#0c182b', carpetThread: '#182b44', carpetAccent: '#29415a', sky: '#c5dbff', ground: '#15243b', keyLight: '#c7d9f0',
  }),
  neon: theme('neon', 'Neon', 'Nền than với viền sáng tím và xanh ngọc; không nhấp nháy.', {
    background: '#100819', platform: '#20132c', carpet: '#281a37', wall: '#1a1026', felt: '#30203e', feltDark: '#211631',
    wood: '#35283e', trim: '#745789', curtain: '#40263e', fabric: '#322139', warm: '#e5b9ff', warmEmission: '#a776c4',
    cool: '#b8f2ed', coolEmission: '#69b6b0', carpetBase: '#1b1128', carpetThread: '#31223d', carpetAccent: '#553768', sky: '#e2d1fa', ground: '#2b1738', keyLight: '#d8c6e9',
  }),
  galaxy: theme('galaxy', 'Galaxy', 'Xanh đêm và tím thiên hà trên cùng kiến trúc rạp, không thêm hạt chuyển động.', {
    background: '#08091a', platform: '#16192f', carpet: '#212342', wall: '#14172c', felt: '#2c2e4c', feltDark: '#202039',
    wood: '#30314c', trim: '#887fa7', curtain: '#34304e', fabric: '#292746', warm: '#ddd0f4', warmEmission: '#9b88b8',
    cool: '#bedafa', coolEmission: '#739ac5', carpetBase: '#17162e', carpetThread: '#2b2947', carpetAccent: '#49436b', sky: '#d1d7f5', ground: '#29203e', keyLight: '#ddd3ee',
  }),
  retro: theme('retro', 'Retro', 'Nâu đất, xanh olive và đồng ấm gợi rạp phim cổ điển.', {
    background: '#15110b', platform: '#2b2418', carpet: '#363323', wall: '#282419', felt: '#3e412d', feltDark: '#2d3224',
    wood: '#6b4b2d', trim: '#ba915b', curtain: '#6b3c29', fabric: '#4b3828', warm: '#ffe4b3', warmEmission: '#cba16b',
    cool: '#d3d7ae', coolEmission: '#919e76', carpetBase: '#29251b', carpetThread: '#423d2c', carpetAccent: '#6b5b37', sky: '#e4e2c9', ground: '#383024', keyLight: '#ffe2b7',
  }),
})
/** @type {readonly CinemaThemeId[]} */
export const CINEMA_THEME_IDS = Object.freeze(['default', 'classic', 'midnight', 'neon', 'galaxy', 'retro'])
/** @param {unknown} value @returns {value is CinemaThemeId} */
export function isCinemaTheme(value) { return typeof value === 'string' && Object.hasOwn(CINEMA_THEMES, value) }
/** @param {unknown} value */
export function getCinemaTheme(value) { return CINEMA_THEMES[isCinemaTheme(value) ? value : 'default'] }
/** @param {unknown} plan @param {unknown} id */
export function canUseCinemaTheme(plan, id) { return isCinemaTheme(id) && getPlanCapabilities(plan).cinema.themes.includes(id) }
/** @param {unknown} plan @param {unknown} selected @returns {CinemaThemeId} */
export function resolveCinemaTheme(plan, selected) { return isCinemaTheme(selected) && canUseCinemaTheme(plan, selected) ? selected : 'default' }
