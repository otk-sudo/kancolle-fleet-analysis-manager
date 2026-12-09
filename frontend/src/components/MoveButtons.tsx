type Props = {
  /** 動かす人の提督名。ボタンの読み上げ用の名前に使う */
  admiralName: string
  /** 「上へ」「下へ」ボタンの id。並べ替えた後に、押したボタンへフォーカスを戻すためにページ側で使う */
  upId: string
  downId: string
  /** グループの一番上なら false（「上へ」を押せなくする） */
  canMoveUp: boolean
  /** グループの一番下なら false（「下へ」を押せなくする） */
  canMoveDown: boolean
  onMoveUp: () => void
  onMoveDown: () => void
}

/**
 * 並べ替えの「上へ」「下へ」のボタン（design-plan.html v1.1 の4章）。
 * ドラッグできない人も、クリックやタップだけで順番を変えられるようにする（WCAG 2.5.7）。
 * 見た目は ▲ ▼ の絵だけにして表を混み合わせないが、読み上げでは「夕凪 提督を上へ」のように、
 * 誰をどちらへ動かすかがわかる名前（aria-label）を読ませる。
 */
function MoveButtons({ admiralName, upId, downId, canMoveUp, canMoveDown, onMoveUp, onMoveDown }: Props) {
  return (
    <>
      <button
        type="button"
        id={upId}
        className="move-button"
        aria-label={`${admiralName} 提督を上へ`}
        disabled={!canMoveUp}
        onClick={onMoveUp}
      >
        {/* aria-hidden: 絵は読み上げない（名前は aria-label で伝える） */}
        <svg width="12" height="10" viewBox="0 0 12 10" fill="currentColor" aria-hidden="true">
          <path d="M6 0 L12 10 L0 10 Z" />
        </svg>
      </button>
      <button
        type="button"
        id={downId}
        className="move-button"
        aria-label={`${admiralName} 提督を下へ`}
        disabled={!canMoveDown}
        onClick={onMoveDown}
      >
        <svg width="12" height="10" viewBox="0 0 12 10" fill="currentColor" aria-hidden="true">
          <path d="M0 0 L12 0 L6 10 Z" />
        </svg>
      </button>
    </>
  )
}

export default MoveButtons
