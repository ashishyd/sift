/** Folder and file name of a path. The home folder is shortened to ~ on macOS. */
export function splitPath(path: string): { dir: string; name: string } {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return {
    dir: path.slice(0, Math.max(cut, 1)).replace(/^\/Users\/[^/]+/, '~'),
    name: path.slice(cut + 1)
  }
}
