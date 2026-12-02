import React from 'react';
import { DialStyle } from '../../types/models';
import { ArchPadDial, DialProps } from './ArchPadDial';
import { BeadStringDial } from './BeadStringDial';
import { ClassicCircularDial } from './ClassicCircularDial';
import { HaloDial } from './HaloDial';

export interface DialRendererProps extends DialProps {
  dialStyle: DialStyle;
}

export function DialRenderer({
  dialStyle,
  ...props
}: DialRendererProps): React.JSX.Element {
  switch (dialStyle) {
    case 'halo':
      return <HaloDial {...props} />;
    case 'classic_circular':
      return <ClassicCircularDial {...props} />;
    case 'bead_string':
      return <BeadStringDial {...props} />;
    case 'arch_pad':
    default:
      return <ArchPadDial {...props} />;
  }
}
