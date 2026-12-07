import React, { useId } from 'react';
import Select, { components } from 'react-select';
import { ChevronDown } from 'lucide-react';

function DropdownIndicator(props) {
  return <components.DropdownIndicator {...props}><ChevronDown size={16} /></components.DropdownIndicator>;
}

export default function FieldSelect({ label, options, value, onChange, searchable = true }) {
  const id = useId();
  return <div className="field-label">
    <label htmlFor={id}>{label}</label>
    <Select inputId={id} instanceId={id} options={options}
      value={options.find(option => option.value === value) ?? null}
      onChange={option => { if (option) onChange(option.value); }}
      getOptionValue={option => String(option.value)}
      unstyled classNamePrefix="field-select" isSearchable={searchable}
      menuPlacement="auto" menuPosition="fixed" menuPortalTarget={document.body}
      styles={{ menuPortal: base => ({ ...base, zIndex: 20 }) }}
      components={{ DropdownIndicator, IndicatorSeparator: null }}
      placeholder="Выберите столбец" noOptionsMessage={() => 'Совпадений нет'}
      screenReaderStatus={({ count }) => 'Доступно вариантов: ' + count} />
  </div>;
}
