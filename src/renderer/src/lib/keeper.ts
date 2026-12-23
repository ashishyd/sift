import type { DuplicateGroup } from '@shared/types'

/**
 * The copy to keep in a duplicate group when the user picked a folder rule, or undefined.
 * Only a folder directly under the home folder counts (/Users/<name>/<folder>/...), so a
 * nested folder such as ~/Documents/Pictures/ does not match "Pictures".
 */
export function keeperForRule(files: string[], folder: string): string | undefined {
  if (!folder) return undefined
  const prefix = new RegExp(`^/Users/[^/]+/${folder}/`)
  return files.find((f) => prefix.test(f))
}

/** The copy a group keeps: picked by hand, else by the folder rule, else the oldest (listed first). */
export function keeperOf(
  group: DuplicateGroup,
  chosen: Record<string, string>,
  folder: string
): string {
  const byHand = chosen[group.hash]
  if (byHand && group.files.includes(byHand)) return byHand
  return keeperForRule(group.files, folder) ?? group.files[0]
}

/** Every copy that would move, for the groups not skipped. Each group always keeps one file. */
export function copiesToMove(
  groups: DuplicateGroup[],
  skipped: Set<string>,
  chosen: Record<string, string>,
  folder: string
): string[] {
  return groups
    .filter((g) => !skipped.has(g.hash))
    .flatMap((g) => {
      const keep = keeperOf(g, chosen, folder)
      return g.files.filter((f) => f !== keep)
    })
}
