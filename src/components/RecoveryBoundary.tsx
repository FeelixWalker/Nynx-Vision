import { Component, type ReactNode } from 'react';

export class RecoveryBoundary extends Component<{ children:ReactNode; label?:string }, { failed:boolean; reloadRequired:boolean }> {
  state = { failed:false, reloadRequired:false };
  static getDerivedStateFromError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return { failed:true, reloadRequired:/dynamically imported module|Importing a module script|Loading (?:CSS )?chunk .* failed|Unable to preload CSS/i.test(message) };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section role="alert" style={{padding:16,overflowWrap:'anywhere'}}><h3>{this.props.label ?? 'Panel'} could not be displayed</h3><p>Your saved data has not been cleared.</p>{this.state.reloadRequired && <p>This view could not finish loading. Retry to reopen it.</p>}<button type="button" onClick={() => { if (this.state.reloadRequired) window.location.reload(); else this.setState({failed:false}); }}>Retry panel</button><button type="button" onClick={() => { window.location.hash='/home'; window.location.reload(); }}>Return Home</button></section>;
  }
}
