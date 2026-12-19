import type React from 'react';

import { Box, Button, TextField } from '@mui/material';
import { DialogSelectID } from '@iobroker/gui-components';
import { ConfigGeneric, type ConfigGenericProps, type ConfigGenericState } from '@iobroker/json-config';

import StateValueInfo from './StateValueInfo';

interface ObjectIdComponentState extends ConfigGenericState {
    showSelectId: boolean;
}

/**
 * The field for an object ID, as `type: "objectId"` of jsonConfig, with the current value of the state
 * and the time of its last update below it.
 */
export default class ObjectIdComponent extends ConfigGeneric<ConfigGenericProps, ObjectIdComponentState> {
    constructor(props: ConfigGenericProps) {
        super(props);
        this.state = {
            ...this.state,
            value: ConfigGeneric.getValue(props.data, props.attr) || '',
            showSelectId: false,
        };
    }

    componentDidUpdate(prevProps: ConfigGenericProps): void {
        // the configuration was changed from outside, e.g. loaded from a file
        const value = ConfigGeneric.getValue(this.props.data, this.props.attr) || '';
        if (value !== (ConfigGeneric.getValue(prevProps.data, prevProps.attr) || '') && value !== this.state.value) {
            this.setState({ value });
        }
    }

    private setValue(value: string): void {
        this.setState({ value }, () => this.props.attr && void this.onChange(this.props.attr, value));
    }

    renderItem(error: unknown, disabled: boolean): React.JSX.Element {
        const { schema } = this.props;
        const socket = this.props.oContext.socket;
        const value = (this.state.value as string) || '';

        return (
            <Box sx={{ width: '100%', minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-end' }}>
                    <TextField
                        variant="standard"
                        fullWidth
                        value={value}
                        error={!!error}
                        disabled={disabled}
                        placeholder={this.getText(schema.placeholder)}
                        label={schema.label ? this.getText(schema.label) : undefined}
                        onChange={e => this.setValue(e.target.value)}
                    />
                    <Button
                        color="grey"
                        disabled={disabled}
                        size="small"
                        variant="outlined"
                        sx={{ maxHeight: 48, ml: 0.5, minWidth: 48 }}
                        onClick={() => this.setState({ showSelectId: true })}
                    >
                        ...
                    </Button>
                </Box>
                <StateValueInfo
                    socket={socket}
                    id={value}
                />
                {this.state.showSelectId ? (
                    <DialogSelectID
                        imagePrefix={this.props.oContext.imagePrefix ?? '../..'}
                        dialogName={`admin.${this.props.oContext.adapterName}`}
                        themeType={this.props.oContext.themeType}
                        theme={this.props.oContext.theme}
                        types={['state']}
                        socket={socket}
                        selected={value}
                        onClose={() => this.setState({ showSelectId: false })}
                        onOk={selected => {
                            const id = Array.isArray(selected) ? selected[0] : selected;
                            this.setState({ showSelectId: false });
                            this.setValue(id || '');
                        }}
                    />
                ) : null}
            </Box>
        );
    }
}
