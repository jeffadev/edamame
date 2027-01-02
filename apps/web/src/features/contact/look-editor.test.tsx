import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { setApi } from "@/lib/api/client"
import { dispatchEvent, useLive } from "@/lib/live/store"
import { createMockApi } from "@/lib/mock/mock-api"

import { PeaLook } from "./pea-look"

function button(name: string) {
  return screen.getByRole("button", { name })
}

function slider(name: string) {
  return screen.getByRole("slider", { name })
}

function LiveLook({ id }: { id: string }) {
  const pea = useLive((state) => state.peas[id])
  return pea && <PeaLook pea={pea} />
}

async function openEditor() {
  const api = createMockApi()
  const before = await api.pea("pea-mabel")
  const saveLook = vi.fn(api.saveLook)
  const refreshLook = vi.fn(api.refreshLook)
  setApi({ ...api, saveLook, refreshLook })
  useLive.setState({ peas: { [before.id]: before } })
  render(<LiveLook id={before.id} />)
  const user = userEvent.setup()

  async function open() {
    await user.click(
      await screen.findByRole("button", { name: "Edit Mabel’s look" }),
    )
    await screen.findByRole("dialog", { name: "Edit look" })
  }
  await open()
  return { before, saveLook, refreshLook, user, open }
}

describe("Edit look", () => {
  it("keeps shuffles and edits local until Save, and discards them on Cancel", async () => {
    const { before, saveLook, refreshLook, user, open } = await openEditor()
    expect(button("Save")).toBeDisabled()
    await user.click(button("Shuffle"))
    expect(button("Save")).toBeEnabled()
    await user.click(button("Reset"))
    expect(slider("Hue")).toHaveValue(String(before.hue))
    expect(button("Save")).toBeDisabled()

    fireEvent.change(slider("Hue"), { target: { value: "359" } })
    expect(button("Save")).toBeEnabled()
    await user.click(button("Cancel"))
    await open()
    expect(slider("Hue")).toHaveValue(String(before.hue))
    expect(saveLook).not.toHaveBeenCalled()
    expect(refreshLook).not.toHaveBeenCalled()
    expect(useLive.getState().peas[before.id]).toEqual(before)
  })

  it("follows live changes until an edit, then resets to the latest look", async () => {
    const { before, user } = await openEditor()
    function receive(hue: number) {
      act(() => {
        dispatchEvent({ type: "pea.updated", pea: { ...before, hue } })
      })
    }
    receive(215)
    expect(slider("Hue")).toHaveValue("215")
    expect(button("Save")).toBeDisabled()

    const wink = screen.getByRole("radio", { name: "Wink" })
    await user.click(wink)
    await user.click(screen.getByRole("radio", { name: "Tall" }))
    expect(button("Save")).toBeDisabled()
    receive(160)
    expect(slider("Hue")).toHaveValue("160")

    await user.click(wink)
    receive(332)
    expect(wink).toBeChecked()
    expect(slider("Hue")).toHaveValue("160")
    expect(button("Save")).toBeEnabled()

    await user.click(button("Reset"))
    expect(wink).not.toBeChecked()
    expect(slider("Hue")).toHaveValue("332")
    expect(button("Save")).toBeDisabled()
  })

  it("saves each choice together and shows the saved look on the next edit", async () => {
    const { before, saveLook, user, open } = await openEditor()
    const choices = ["Blue", "Wink", "Grin", "Beanie", "Freckles", "Glasses"]
    for (const name of choices) {
      await user.click(screen.getByRole("radio", { name }))
    }
    fireEvent.change(slider("Head tilt"), { target: { value: "-4" } })
    fireEvent.change(slider("Eye spacing"), { target: { value: "13" } })
    fireEvent.change(slider("Eye height"), { target: { value: "57" } })
    await user.click(button("Save"))
    expect(saveLook).toHaveBeenCalledExactlyOnceWith(before.id, {
      hue: 215,
      traits: {
        eyes: "wink",
        mouth: "grin",
        cheeks: "freckles",
        topper: "beanie",
        extra: "glasses",
        tilt: -4,
        eyeGap: 13,
        eyeY: 57,
      },
    })
    await open()
    for (const name of choices) {
      expect(screen.getByRole("radio", { name })).toBeChecked()
    }
    expect(slider("Head tilt")).toHaveValue("-4")
    expect(slider("Eye spacing")).toHaveValue("13")
    expect(slider("Eye height")).toHaveValue("57")
    expect(button("Save")).toBeDisabled()
  })

  it("blocks a second save while waiting and keeps a failed draft for retry", async () => {
    const { before, saveLook, user } = await openEditor()
    let fail: ((error: Error) => void) | undefined
    saveLook.mockImplementationOnce(
      () =>
        new Promise<never>((_, reject) => {
          fail = reject
        }),
    )
    fireEvent.change(slider("Hue"), { target: { value: "83" } })
    const save = button("Save")
    await user.dblClick(save)
    expect(saveLook).toHaveBeenCalledTimes(1)
    expect(save).toBeDisabled()
    fail?.(new Error("offline"))
    await waitFor(() => {
      expect(save).toBeEnabled()
    })
    expect(slider("Hue")).toHaveValue("83")
    expect(useLive.getState().peas[before.id]).toEqual(before)
    await user.click(save)
    await waitFor(() => {
      expect(useLive.getState().peas[before.id]).toMatchObject({
        avatarSeed: before.avatarSeed,
        hue: 83,
      })
    })
    expect(saveLook).toHaveBeenCalledTimes(2)
  })
})
