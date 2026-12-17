import React, { useCallback, useState } from 'react';
import type {
  TextInputInstance,
  TextInputProps,
} from 'react-native';
import type Feather from '@expo/vector-icons/Feather';
import {
  useController,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';

import { Container, TextInput, Icon } from './styles';

export type FeatherIconName = React.ComponentProps<typeof Feather>['name'];

interface InputProps<T extends FieldValues>
  extends Omit<TextInputProps, 'value' | 'onChangeText' | 'defaultValue'> {
  name: Path<T>;
  control: Control<T>;
  icon: FeatherIconName;
  ref?: React.Ref<TextInputInstance>;
}

function Input<T extends FieldValues>({
  name,
  control,
  icon,
  ref,
  onFocus,
  onBlur,
  ...rest
}: InputProps<T>): React.JSX.Element {
  const {
    field,
    fieldState: { error },
  } = useController({ name, control });

  const [isFocused, setIsFocused] = useState(false);
  const isFilled = !!field.value;

  const handleFocus = useCallback<NonNullable<TextInputProps['onFocus']>>(
    event => {
      setIsFocused(true);
      onFocus?.(event);
    },
    [onFocus],
  );

  const handleBlur = useCallback<NonNullable<TextInputProps['onBlur']>>(
    event => {
      setIsFocused(false);
      field.onBlur();
      onBlur?.(event);
    },
    [field, onBlur],
  );

  return (
    <Container
        $isFocused={isFocused}
        $isErrored={!!error}
        testID={`input-${name}`}
      >
        <Icon
          name={icon}
          size={20}
          color={
            error ? '#c53030' : isFocused || isFilled ? '#ff9000' : '#666360'
          }
        />
        <TextInput
          {...rest}
          ref={ref}
          keyboardAppearance="dark"
          placeholderTextColor="#666360"
          value={field.value ?? ''}
          onChangeText={field.onChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
        />
    </Container>
  );
}

export default Input;
