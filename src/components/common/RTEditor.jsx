import React from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { sanitizeForEditor } from './markdownPipeline';

class RTEditor extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      value: sanitizeForEditor(props.defaultValue),
    }
  }

  componentDidUpdate(prevProps) {
    // Text that's loaded, not typed here
    if(!prevProps.defaultValue && this.props.defaultValue && this.props.defaultValue !== this.state.value)
      this.setState({value: sanitizeForEditor(this.props.defaultValue)})
  }

  // The editor also rewrites the HTML it's given as its own. Only what's edited is a change, so text that's left alone
  // is saved as it was.
  onChange = (value, delta, source) => this.setState({value: value}, () => source === 'user' && this.props.onChange(value))

  render() {
    const { value } = this.state;
    const { label, placeholder, readOnly } = this.props
    return (
      <React.Fragment>
        {
          label &&
            <div className='col-xs-12 padding-0'>
              <h3>{label}</h3>
            </div>
        }
        <div className='col-xs-12 padding-0'>
          <ReactQuill
            theme="snow"
            value={value}
            modules={RTEditor.modules}
            onChange={this.onChange}
            placeholder={placeholder}
            readOnly={readOnly}
          />
        </div>
      </React.Fragment>
    )
  }
}

RTEditor.modules = {
  toolbar: [
    [{ 'header': '1'}, {'header': '2'}, { 'font': [] }],
    ['bold', 'italic', 'underline', 'strike', 'blockquote'],
    [{'list': 'ordered'}, {'list': 'bullet'}, {'indent': '-1'}, {'indent': '+1'}],
    ['link',],
    ['clean'],
    [{ 'align': [] }]
  ],
  clipboard: {
    // toggle to add extra line breaks when pasting HTML:
    matchVisual: false,
  }
};
/*
 * Quill editor formats
 * See https://quilljs.com/docs/formats/
 */
RTEditor.formats = [
  'header', 'font', 'size',
  'bold', 'italic', 'underline', 'strike', 'blockquote',
  'list', 'bullet', 'indent',
  'link', 'image', 'video'
];

export default RTEditor;
