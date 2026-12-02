import * as React from 'react'
import { Dialog, DialogContent, DialogFooter } from '../dialog'
import { Repository } from '../../models/repository'
import { Dispatcher } from '../dispatcher'
import { Row } from '../lib/row'
import { Ref } from '../lib/ref'
import { RadioGroup } from '../lib/radio-group'
import { OkCancelButtonGroup } from '../dialog/ok-cancel-button-group'
import { Commit, shortenSHA } from '../../models/commit'
import { GitResetMode } from '../../lib/git/reset'

/** What to do with the changes of the commits a reset takes off the branch. */
type ResetChoice = 'keep' | 'discard'

const resetChoices: ReadonlyArray<ResetChoice> = ['keep', 'discard']

interface IWarningBeforeResetProps {
  readonly dispatcher: Dispatcher
  readonly repository: Repository
  readonly commit: Commit

  /** The branch being reset, or null when HEAD is detached. */
  readonly branchName: string | null

  /** How many commits the reset takes off the branch. */
  readonly removedCommitCount: number

  /** How many of those commits are already on the branch's upstream. */
  readonly pushedCommitCount: number

  readonly hasUncommittedChanges: boolean

  readonly onDismissed: () => void
}

interface IWarningBeforeResetState {
  readonly isLoading: boolean
  readonly choice: ResetChoice
}

const pluralize = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`

/**
 * Confirms resetting the current branch to an earlier commit, says what the
 * reset takes off the branch, and asks whether to keep those changes in the
 * working directory or throw them away.
 */
export class WarningBeforeReset extends React.Component<
  IWarningBeforeResetProps,
  IWarningBeforeResetState
> {
  public constructor(props: IWarningBeforeResetProps) {
    super(props)
    this.state = { isLoading: false, choice: 'keep' }
  }

  public render() {
    const title = __DARWIN__ ? 'Reset to Commit' : 'Reset to commit'
    const { commit, branchName, removedCommitCount } = this.props
    const isDiscarding = this.state.choice === 'discard'

    return (
      <Dialog
        id="warning-before-reset"
        type="warning"
        title={title}
        loading={this.state.isLoading}
        disabled={this.state.isLoading}
        onSubmit={this.onSubmit}
        onDismissed={this.props.onDismissed}
        role="alertdialog"
        ariaDescribedBy="reset-warning-message"
      >
        <DialogContent>
          <div id="reset-warning-message">
            <Row>
              <span>
                Reset {branchName !== null ? <Ref>{branchName}</Ref> : 'HEAD'}{' '}
                to <Ref>{shortenSHA(commit.sha)}</Ref> {commit.summary}?
              </span>
            </Row>
            <Row>
              {removedCommitCount > 0
                ? `This takes ${pluralize(
                    removedCommitCount,
                    'commit'
                  )} off the branch.`
                : 'This moves the branch to that commit.'}
            </Row>
            {this.renderPushedWarning()}
          </div>
          <Row>
            <RadioGroup<ResetChoice>
              ariaLabelledBy="reset-warning-message"
              selectedKey={this.state.choice}
              radioButtonKeys={resetChoices}
              onSelectionChanged={this.onChoiceChanged}
              renderRadioButtonLabelContents={this.renderChoiceLabel}
            />
          </Row>
        </DialogContent>
        <DialogFooter>
          <OkCancelButtonGroup
            destructive={true}
            okButtonText={isDiscarding ? 'Reset and Discard' : 'Reset'}
          />
        </DialogFooter>
      </Dialog>
    )
  }

  private renderPushedWarning() {
    const { pushedCommitCount } = this.props

    if (pushedCommitCount === 0) {
      return null
    }

    return (
      <Row>
        {pushedCommitCount === 1
          ? '1 of them has already been pushed.'
          : `${pushedCommitCount} of them have already been pushed.`}{' '}
        The branch will be behind its remote afterwards, and pulling brings them
        back. Removing them from the remote takes a force push.
      </Row>
    )
  }

  private renderChoiceLabel = (choice: ResetChoice) => {
    if (choice === 'keep') {
      return this.props.hasUncommittedChanges
        ? 'Keep the changes: they join your uncommitted changes'
        : 'Keep the changes as uncommitted changes'
    }

    return this.props.hasUncommittedChanges
      ? 'Discard the changes, along with your uncommitted changes (cannot be undone)'
      : 'Discard the changes (cannot be undone)'
  }

  private onChoiceChanged = (choice: ResetChoice) => {
    this.setState({ choice })
  }

  private onSubmit = async () => {
    const { dispatcher, repository, commit, onDismissed } = this.props
    const mode =
      this.state.choice === 'discard' ? GitResetMode.Hard : GitResetMode.Mixed

    this.setState({ isLoading: true })

    try {
      await dispatcher.resetToCommit(repository, commit, false, mode)
    } finally {
      this.setState({ isLoading: false })
    }

    onDismissed()
  }
}
