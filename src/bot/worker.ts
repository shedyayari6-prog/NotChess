// Runs the search off the main thread so the board stays responsive.
import type { Action, Setup } from '../engine/types'
import { chooseAction } from './bot'

onmessage = (e: MessageEvent<{ actions: Action[]; setup: Setup }>) => postMessage(chooseAction(e.data.actions, e.data.setup))
