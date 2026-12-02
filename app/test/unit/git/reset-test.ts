import { describe, it } from 'node:test'
import assert from 'node:assert'
import * as path from 'path'

import { Repository } from '../../../src/models/repository'
import { reset, resetPaths, GitResetMode } from '../../../src/lib/git/reset'
import { getResetCommitCounts } from '../../../src/lib/git/rev-list'
import { getStatusOrThrow } from '../../helpers/status'
import { setupFixtureRepository } from '../../helpers/repositories'
import { exec } from 'dugite'

import { unlink, writeFile } from 'fs/promises'

describe('git/reset', () => {
  describe('reset', () => {
    it('can hard reset a repository', async t => {
      const testRepoPath = await setupFixtureRepository(t, 'test-repo')
      const repository = new Repository(testRepoPath, -1, null, false)

      const repoPath = repository.path
      const fileName = 'README.md'
      const filePath = path.join(repoPath, fileName)

      await writeFile(filePath, 'Hi world\n')

      await reset(repository, GitResetMode.Hard, 'HEAD')

      const status = await getStatusOrThrow(repository)
      assert.equal(status.workingDirectory.files.length, 0)
    })
  })

  describe('resetPaths', () => {
    it.skip('resets discarded staged file', async t => {
      const testRepoPath = await setupFixtureRepository(t, 'test-repo')
      const repository = new Repository(testRepoPath, -1, null, false)

      const repoPath = repository.path
      const fileName = 'README.md'
      const filePath = path.join(repoPath, fileName)

      // modify the file
      await writeFile(filePath, 'Hi world\n')

      // stage the file, then delete it to mimic discarding
      exec(['add', fileName], repoPath)
      await unlink(filePath)

      await resetPaths(repository, GitResetMode.Mixed, 'HEAD', [filePath])

      // then checkout the version from the index to restore it
      await exec(['checkout-index', '-f', '-u', '-q', '--', fileName], repoPath)

      const status = await getStatusOrThrow(repository)
      assert.equal(status.workingDirectory.files.length, 0)
    })
  })

  describe('getResetCommitCounts', () => {
    const commitFile = async (
      repoPath: string,
      fileName: string,
      content: string,
      message: string
    ) => {
      await writeFile(path.join(repoPath, fileName), content)
      await exec(['add', fileName], repoPath)
      await exec(['commit', '-m', message], repoPath)
      const { stdout } = await exec(['rev-parse', 'HEAD'], repoPath)
      return stdout.trim()
    }

    it('counts removed and pushed commits accurately on linear and diverged branches', async t => {
      const testRepoPath = await setupFixtureRepository(t, 'test-repo')
      const repository = new Repository(testRepoPath, -1, null, false)

      const c0 = (await exec(['rev-parse', 'HEAD'], testRepoPath)).stdout.trim()
      const c1 = await commitFile(testRepoPath, 'a.txt', '1\n', 'c1')
      const c2 = await commitFile(testRepoPath, 'a.txt', '2\n', 'c2')
      // Pretend upstream is at c2.
      await exec(['update-ref', 'refs/remotes/origin/main', c2], testRepoPath)
      await commitFile(testRepoPath, 'a.txt', '3\n', 'c3')

      // Resetting from c3 back to c0 removes c1, c2, c3; c1 and c2 are pushed.
      assert.deepStrictEqual(
        await getResetCommitCounts(repository, c0, 'origin/main'),
        { removedCommitCount: 3, pushedCommitCount: 2 }
      )

      // Resetting back to c2 only removes c3 (unpushed).
      assert.deepStrictEqual(
        await getResetCommitCounts(repository, c2, 'origin/main'),
        { removedCommitCount: 1, pushedCommitCount: 0 }
      )

      // Without an upstream, none are reported as pushed.
      assert.deepStrictEqual(await getResetCommitCounts(repository, c0, null), {
        removedCommitCount: 3,
        pushedCommitCount: 0,
      })

      // With a missing upstream ref, returns 0 pushed instead of failing.
      assert.deepStrictEqual(
        await getResetCommitCounts(repository, c0, 'origin/deleted'),
        { removedCommitCount: 3, pushedCommitCount: 0 }
      )

      // Diverged upstream: origin/main has 2 extra commits HEAD doesn't have.
      await exec(['checkout', '-b', 'remote-side', c1], testRepoPath)
      await commitFile(testRepoPath, 'u.txt', 'u1\n', 'u1')
      const u2 = await commitFile(testRepoPath, 'u.txt', 'u2\n', 'u2')
      await exec(['update-ref', 'refs/remotes/origin/main', u2], testRepoPath)
      await exec(['checkout', '-'], testRepoPath)

      // Resetting from c3 back to c0 removes c1, c2, c3. Only c1 is reachable
      // from origin/main (u1 and u2 must NOT inflate pushedCommitCount).
      assert.deepStrictEqual(
        await getResetCommitCounts(repository, c0, 'origin/main'),
        { removedCommitCount: 3, pushedCommitCount: 1 }
      )
    })
  })
})
