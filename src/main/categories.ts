import { homedir, tmpdir } from 'os'
import { join } from 'path'
import type { CategoryDef } from '../shared/types'
import { platform } from './platform'
import { windowsCategoryDefs } from './categories.win'

const home = homedir()
const h = (...parts: string[]): string => join(home, ...parts)

/**
 * Known, well-understood macOS/dev-tool locations that are generally safe to
 * regenerate or already-processed by the OS. Risk levels:
 *  - safe: OS/tool regenerates this automatically, near-zero chance of data loss
 *  - caution: usually fine, but skim the list before clearing
 *  - review: could contain user data (old downloads, big files) — look first
 */
const MAC_CATEGORY_DEFS: CategoryDef[] = [
  {
    id: 'user-caches',
    label: 'App Caches',
    description: 'Per-app cache data in ~/Library/Caches. Apps rebuild these automatically.',
    risk: 'safe',
    paths: [h('Library', 'Caches')]
  },
  {
    id: 'xcode-derived-data',
    label: 'Xcode DerivedData',
    description: 'Build intermediates Xcode regenerates on the next build.',
    risk: 'safe',
    paths: [h('Library', 'Developer', 'Xcode', 'DerivedData')]
  },
  {
    id: 'xcode-archives',
    label: 'Xcode Archives',
    description: 'Old app archives from past builds/exports. Keep any you may need to re-submit.',
    risk: 'review',
    paths: [h('Library', 'Developer', 'Xcode', 'Archives')],
    minAgeDays: 90
  },
  {
    id: 'ios-device-support',
    label: 'iOS DeviceSupport',
    description: 'Debug symbols for old iOS versions you no longer test against.',
    risk: 'caution',
    paths: [h('Library', 'Developer', 'Xcode', 'iOS DeviceSupport')]
  },
  {
    id: 'simulator-caches',
    label: 'iOS Simulator Caches',
    description: 'CoreSimulator cache data, not simulator devices themselves.',
    risk: 'safe',
    paths: [h('Library', 'Developer', 'CoreSimulator', 'Caches')]
  },
  {
    id: 'npm-cache',
    label: 'npm / pnpm / yarn Cache',
    description: 'Package manager download caches. Re-downloaded on demand.',
    risk: 'safe',
    paths: [
      h('.npm', '_cacache'),
      h('Library', 'pnpm', 'store'),
      h('.local', 'share', 'pnpm', 'store'),
      h('Library', 'Caches', 'Yarn')
    ]
  },
  {
    id: 'browser-caches',
    label: 'Browser Caches',
    description: 'Chrome, Firefox, Safari, Edge and Arc download caches. Safe to clear — pages re-cache on visit.',
    risk: 'safe',
    paths: [
      h('Library', 'Caches', 'Google', 'Chrome'),
      h('Library', 'Caches', 'Firefox'),
      h('Library', 'Caches', 'com.apple.Safari'),
      h('Library', 'Caches', 'CloudKit', 'com.apple.Safari'),
      h('Library', 'Caches', 'com.microsoft.edgemac'),
      h('Library', 'Caches', 'company.thebrowser.Browser'),
      h('Library', 'Caches', 'BraveSoftware')
    ]
  },
  {
    id: 'dev-tool-caches',
    label: 'Gradle / Cargo / pip / uv / Go / Bun',
    description: 'Language and mobile package caches. Regenerated on the next build or install.',
    risk: 'safe',
    paths: [
      h('.gradle', 'caches'),
      h('.cargo', 'registry'),
      h('.cargo', 'git'),
      h('.cache', 'pip'),
      h('Library', 'Caches', 'pip'),
      h('Library', 'Caches', 'CocoaPods'),
      h('.cache', 'uv'),
      h('.bun', 'install', 'cache'),
      h('go', 'pkg', 'mod')
    ]
  },
  {
    id: 'homebrew-cache',
    label: 'Homebrew Cache',
    description: 'Downloaded bottles/formula archives Homebrew keeps after install.',
    risk: 'safe',
    paths: [h('Library', 'Caches', 'Homebrew')]
  },
  {
    id: 'docker-data',
    label: 'Docker Desktop Data',
    description: 'Docker Desktop VM disk image — images/containers you no longer use.',
    risk: 'review',
    paths: [h('Library', 'Containers', 'com.docker.docker', 'Data', 'vms')]
  },
  {
    id: 'ai-model-caches',
    label: 'Local AI models',
    description:
      'Hugging Face, LM Studio and Ollama model downloads. Re-downloaded when a tool needs them, which can be many GB and may need a login.',
    risk: 'caution',
    paths: [
      h('.cache', 'huggingface', 'hub'),
      h('.lmstudio', 'models'),
      h('.cache', 'lm-studio', 'models'),
      h('.ollama', 'models')
    ]
  },
  {
    id: 'maven-repo',
    label: 'Maven repository',
    description:
      'Downloaded Java dependencies. Can also hold artifacts you built and installed locally, which cannot be downloaded again.',
    risk: 'review',
    paths: [h('.m2', 'repository')]
  },
  {
    id: 'node-versions',
    label: 'Installed Node versions',
    description:
      'Node versions from nvm, fnm and Volta. Keep the ones your projects use; global packages go with them.',
    risk: 'review',
    paths: [
      h('.nvm', 'versions', 'node'),
      h('.local', 'share', 'fnm', 'node-versions'),
      h('Library', 'Application Support', 'fnm', 'node-versions'),
      h('.volta', 'tools', 'image', 'node')
    ]
  },
  {
    id: 'android-system-images',
    label: 'Android emulator images',
    description: 'Android SDK system images for emulators. Android Studio downloads them again on demand.',
    risk: 'caution',
    paths: [h('Library', 'Android', 'sdk', 'system-images')]
  },
  {
    id: 'vm-container-stores',
    label: 'VMs & container engines',
    description:
      'OrbStack, Colima, Lima, UTM and Android emulator disks. These can hold container volumes, databases and emulator state — check before clearing.',
    risk: 'review',
    paths: [
      h('Library', 'Group Containers', 'HUAQ24HBR6.dev.orbstack', 'data'),
      h('.colima'),
      h('.lima'),
      h('Library', 'Containers', 'com.utmapp.UTM', 'Data', 'Documents'),
      h('.android', 'avd')
    ]
  },
  {
    id: 'user-temp',
    label: 'Temporary Files',
    description:
      'Per-user temp folder that macOS only fully clears on restart. Items under 2 days old are skipped since apps may be using them.',
    risk: 'safe',
    paths: [tmpdir()],
    minAgeDays: 2
  },
  {
    id: 'trash',
    label: 'Trash',
    description: 'Files already in Trash. Empty Trash from Sift when you are ready — permanent.',
    risk: 'caution',
    paths: [h('.Trash')]
  },
  {
    id: 'logs',
    label: 'Log Files',
    description: 'Diagnostic and crash logs older than 30 days.',
    risk: 'safe',
    paths: [h('Library', 'Logs'), h('Library', 'Application Support', 'CrashReporter')],
    minAgeDays: 30
  },
  {
    id: 'downloads-old',
    label: 'Old Downloads',
    description: 'Files in Downloads untouched for 90+ days.',
    risk: 'review',
    paths: [h('Downloads')],
    minAgeDays: 90
  },
  {
    id: 'orphaned-dmgs',
    label: 'Old Disk Images',
    description: 'DMG/ISO installers on Desktop and Downloads older than 30 days — usually safe after the app is installed.',
    risk: 'review',
    paths: [h('Desktop'), h('Downloads')],
    minAgeDays: 30
  },
  {
    id: 'ios-backups',
    label: 'iOS Device Backups',
    description:
      'Full iPhone/iPad backups made via Finder. Check Finder > device management before deleting — this may be your only backup of a device.',
    risk: 'review',
    paths: [h('Library', 'Application Support', 'MobileSync', 'Backup')]
  },
  {
    id: 'mail-downloads',
    label: 'Mail Downloads',
    description:
      'Cached email attachments. Mail re-downloads these from IMAP servers on demand; POP or local-only accounts may lose access to old ones.',
    risk: 'caution',
    paths: [h('Library', 'Containers', 'com.apple.mail', 'Data', 'Library', 'Mail Downloads')],
    minAgeDays: 30
  },
  {
    id: 'messages-attachments',
    label: 'Messages Attachments',
    description:
      'Photos, videos and files sent or received in Messages. This is real content people sent you — review before clearing.',
    risk: 'review',
    paths: [h('Library', 'Messages', 'Attachments')],
    minAgeDays: 180
  },
  {
    id: 'pictures-library',
    label: 'Pictures & Photos Library',
    description:
      "Shown for visibility — your Photos Library and anything else directly in Pictures. Sift won't reach inside the library package.",
    risk: 'review',
    paths: [h('Pictures')]
  },
  {
    id: 'node-modules',
    label: 'Stale project artefacts',
    description:
      'node_modules, build output, Rust target and Python venvs in projects with no file changes for 90+ days. Each row shows the command that restores it.',
    risk: 'caution',
    paths: [],
    minAgeDays: 90
  },
  {
    id: 'large-files',
    label: 'Large & Unused Files',
    description: 'Files over 200MB across Desktop, Documents and Downloads, untouched for 180+ days.',
    risk: 'review',
    paths: [h('Desktop'), h('Documents'), h('Downloads')],
    minAgeDays: 180
  }
]

/** The scan targets for the OS we are running on. */
export const CATEGORY_DEFS: CategoryDef[] =
  platform === 'win'
    ? windowsCategoryDefs({
        home,
        localAppData: process.env.LOCALAPPDATA ?? h('AppData', 'Local'),
        tmp: tmpdir()
      })
    : MAC_CATEGORY_DEFS

export const DEV_SEARCH_ROOTS = [h('Desktop'), h('Documents'), h('Developer'), h('Projects'), h('dev'), home]
