import './style.css';
import {mountConverter} from './converter.js';
import {mountStudio} from './studio.js';
mountConverter({createEditor:mountStudio});
