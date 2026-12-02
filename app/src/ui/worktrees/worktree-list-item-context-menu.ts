import * as Path from 'path'

import { IMenuItem } from '../../lib/menu-item'
import { writeClipboardText } from '../main-process-proxy'
import {
  DefaultEditorLabel,
  DefaultShellLabel,
  RevealInFileManagerLabel,
} from '../lib/context-menu'

interface IWorktreeContextMenuConfig {
  readonly path: string
  readonly isMainWorktree: boolean
  readonly isLocked: boolean
  readonly isPrunable?: boolean
  readonly shellLabel?: string
  readonly externalEditorLabel?: string
  readonly onOpenInShell?: (path: string) => void
  readonly onShowInFileManager?: (path: string) => void
  readonly onOpenInExternalEditor?: (path: string) => void
  readonly onRenameWorktree?: (path: string) => void
  readonly onRemoveWorktree?: (path: string) => void
}

export function generateWorktreeContextMenuItems(
  config: IWorktreeContextMenuConfig
): ReadonlyArray<IMenuItem> {
  const {
    path,
    isMainWorktree,
    isLocked,
    isPrunable = false,
    shellLabel,
    externalEditorLabel,
    onOpenInShell,
    onShowInFileManager,
    onOpenInExternalEditor,
    onRenameWorktree,
    onRemoveWorktree,
  } = config
  const name = Path.basename(path)
  const items = new Array<IMenuItem>()

  if (onRenameWorktree !== undefined) {
    items.push({
      label: 'Rename…',
      action: () => onRenameWorktree(path),
      enabled: !isMainWorktree && !isLocked,
    })
  }

  items.push({
    label: __DARWIN__ ? 'Copy Worktree Name' : 'Copy worktree name',
    action: () => writeClipboardText(name),
  })

  items.push({
    label: __DARWIN__ ? 'Copy Worktree Path' : 'Copy worktree path',
    action: () => writeClipboardText(path),
  })

  if (
    onOpenInShell !== undefined ||
    onShowInFileManager !== undefined ||
    onOpenInExternalEditor !== undefined
  ) {
    const openInShell = shellLabel ? `Open in ${shellLabel}` : DefaultShellLabel
    const openInExternalEditor = externalEditorLabel
      ? `Open in ${externalEditorLabel}`
      : DefaultEditorLabel

    items.push({ type: 'separator' })

    if (onOpenInShell !== undefined) {
      items.push({
        label: openInShell,
        action: () => onOpenInShell(path),
        enabled: !isPrunable,
      })
    }

    if (onShowInFileManager !== undefined) {
      items.push({
        label: RevealInFileManagerLabel,
        action: () => onShowInFileManager(path),
        enabled: !isPrunable,
      })
    }

    if (onOpenInExternalEditor !== undefined) {
      items.push({
        label: openInExternalEditor,
        action: () => onOpenInExternalEditor(path),
        enabled: !isPrunable,
      })
    }
  }

  items.push({ type: 'separator' })

  if (onRemoveWorktree !== undefined) {
    items.push({
      label: 'Delete…',
      action: () => onRemoveWorktree(path),
      enabled: !isMainWorktree && !isLocked,
    })
  }

  return items
}
